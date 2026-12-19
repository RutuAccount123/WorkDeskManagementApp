package com.decentdecor.workdesk.service;

import com.decentdecor.workdesk.dto.achievement.AchievementRequest;
import com.decentdecor.workdesk.dto.achievement.AchievementResponse;
import com.decentdecor.workdesk.entity.Achievement;
import com.decentdecor.workdesk.entity.AchievementRecipient;
import com.decentdecor.workdesk.entity.Employee;
import com.decentdecor.workdesk.entity.enums.NotificationType;
import com.decentdecor.workdesk.exception.BadRequestException;
import com.decentdecor.workdesk.exception.ForbiddenException;
import com.decentdecor.workdesk.exception.NotFoundException;
import com.decentdecor.workdesk.mapper.EmployeeMapper;
import com.decentdecor.workdesk.repository.AchievementRecipientRepository;
import com.decentdecor.workdesk.repository.AchievementRepository;
import com.decentdecor.workdesk.repository.EmployeeRepository;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.support.People;
import com.decentdecor.workdesk.util.OfficeTime;
import com.decentdecor.workdesk.util.Texts;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Events: rewards and appraisals. Admins give an award to people or to a whole team (department); a department admin
 * only to people in the departments they look after. Everyone sees every award on the Events wall. Each person who got
 * one gets a notification and, the first time they open Work Desk afterwards, a full-screen congratulations.
 */
@Service
public class AchievementService {
    /** The badges an award can have (the page shows an emoji and a name for each). */
    public static final Set<String> BADGES = Set.of("TROPHY", "STAR", "TARGET", "APPRAISAL", "APPRECIATION", "IDEA", "TEAMWORK");
    private static final int WALL_SIZE = 300;

    private final AchievementRepository achievements;
    private final AchievementRecipientRepository recipients;
    private final EmployeeRepository employees;
    private final NotificationService notifications;
    private final People people;
    private final EmployeeMapper mapper;
    private final OfficeTime time;

    public AchievementService(AchievementRepository achievements, AchievementRecipientRepository recipients,
                              EmployeeRepository employees, NotificationService notifications, People people,
                              EmployeeMapper mapper, OfficeTime time) {
        this.achievements = achievements;
        this.recipients = recipients;
        this.employees = employees;
        this.notifications = notifications;
        this.people = people;
        this.mapper = mapper;
        this.time = time;
    }

    /** The Events wall: every award, newest first. */
    @Transactional(readOnly = true)
    public List<AchievementResponse> wall(CurrentUser user) {
        Employee me = people.me(user);
        return achievements.findAllByOrderByCreatedAtDescIdDesc(PageRequest.of(0, WALL_SIZE)).stream()
                .map(a -> toResponse(a, me)).toList();
    }

    /** My awards I have not seen the congratulations for yet. */
    @Transactional(readOnly = true)
    public List<AchievementResponse> unseen(CurrentUser user) {
        Employee me = people.me(user);
        return recipients.findByEmployeeIdAndSeenAtIsNullOrderByIdAsc(me.getId()).stream()
                .map(r -> toResponse(r.getAchievement(), me)).toList();
    }

    /** I closed the congratulations: they do not show again. */
    @Transactional
    public Map<String, Integer> markSeen(CurrentUser user) {
        Instant now = time.now();
        List<AchievementRecipient> mine = recipients.findByEmployeeIdAndSeenAtIsNullOrderByIdAsc(people.me(user).getId());
        mine.forEach(r -> r.setSeenAt(now));
        return Map.of("seen", mine.size());
    }

    @Transactional
    public AchievementResponse give(CurrentUser user, AchievementRequest req) {
        Employee me = people.requireAdminRole(user);
        String badge = Texts.trimToEmpty(req.badge()).toUpperCase();
        if (!BADGES.contains(badge)) throw new BadRequestException("Choose a badge");
        String department = Texts.trimToNull(req.department());

        List<Employee> winners = new ArrayList<>();
        if (department != null) {
            if (!people.canViewDepartment(me, department)) throw new ForbiddenException();
            employees.findByActiveTrue().stream().filter(e -> department.equals(e.getDepartment())).forEach(winners::add);
            if (winners.isEmpty()) throw new BadRequestException("No active people in " + department);
        } else {
            for (Long id : new LinkedHashSet<>(req.personIds() == null ? List.of() : req.personIds())) {
                if (id == null) continue;
                Employee e = people.get(id);
                if (!e.isActive()) throw new BadRequestException(e.getFullName() + " is not active");
                if (!e.getId().equals(me.getId()) && !people.canViewDepartment(me, e.getDepartment())) throw new ForbiddenException();
                winners.add(e);
            }
            if (winners.isEmpty()) throw new BadRequestException("Choose who gets the award");
        }

        Achievement a = new Achievement();
        a.setTitle(req.title().strip());
        a.setBadge(badge);
        a.setMessage(Texts.trimToEmpty(req.message()));
        a.setTeam(department);
        a.setGivenBy(me);
        a.setCreatedAt(time.now());
        for (Employee e : winners) {
            AchievementRecipient r = new AchievementRecipient();
            r.setAchievement(a);
            r.setEmployee(e);
            a.getRecipients().add(r);
        }
        achievements.save(a);

        String text = "🎉 Congratulations! " + (department == null ? "You got" : "Your team " + department + " got")
                + " an award: “" + a.getTitle() + "” (see Events)";
        for (Employee e : winners) notifications.send(e, null, NotificationType.ACHIEVEMENT, text);
        return toResponse(a, me);
    }

    /** A full admin, or the person who gave it, can remove an award. */
    @Transactional
    public void delete(CurrentUser user, Long id) {
        Employee me = people.me(user);
        Achievement a = achievements.findById(id).orElseThrow(() -> NotFoundException.of("Award"));
        if (!canDelete(a, me)) throw new ForbiddenException();
        achievements.delete(a);
    }

    private static boolean canDelete(Achievement a, Employee me) {
        return me.isFullAdmin() || (me.isAdmin() && a.getGivenBy() != null && a.getGivenBy().getId().equals(me.getId()));
    }

    private AchievementResponse toResponse(Achievement a, Employee me) {
        List<Employee> got = a.getRecipients().stream().map(AchievementRecipient::getEmployee).toList();
        return new AchievementResponse(a.getId(), a.getTitle(), a.getBadge(), a.getMessage(), a.getTeam(),
                a.getGivenBy() == null ? null : mapper.toRef(a.getGivenBy()), a.getCreatedAt(),
                got.stream().map(mapper::toRef).toList(),
                got.stream().anyMatch(e -> e.getId().equals(me.getId())), canDelete(a, me));
    }
}
