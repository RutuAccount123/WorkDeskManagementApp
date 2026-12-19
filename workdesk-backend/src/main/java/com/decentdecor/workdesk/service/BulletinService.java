package com.decentdecor.workdesk.service;

import com.decentdecor.workdesk.dto.bulletin.BulletinRequest;
import com.decentdecor.workdesk.dto.bulletin.BulletinResponse;
import com.decentdecor.workdesk.entity.Bulletin;
import com.decentdecor.workdesk.entity.Employee;
import com.decentdecor.workdesk.entity.enums.NotificationType;
import com.decentdecor.workdesk.exception.BadRequestException;
import com.decentdecor.workdesk.exception.NotFoundException;
import com.decentdecor.workdesk.mapper.EmployeeMapper;
import com.decentdecor.workdesk.repository.BulletinRepository;
import com.decentdecor.workdesk.repository.EmployeeRepository;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.support.People;
import com.decentdecor.workdesk.util.OfficeTime;
import java.util.Arrays;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The bulletin board (top bar -> Bulletin): picture posts, such as the monthly bulletin poster with the news, rewards,
 * events, a good thought or vendor feedback. Every post has a picture (points are optional and not shown on the page).
 * Everyone reads it; admins post, change and remove; a new post notifies everyone.
 */
@Service
public class BulletinService {
    private static final int IMAGE_SIDE = 2000;

    private final BulletinRepository bulletins;
    private final EmployeeRepository employees;
    private final NotificationService notifications;
    private final ImageService images;
    private final People people;
    private final EmployeeMapper mapper;
    private final OfficeTime time;

    public BulletinService(BulletinRepository bulletins, EmployeeRepository employees, NotificationService notifications,
                           ImageService images, People people, EmployeeMapper mapper, OfficeTime time) {
        this.bulletins = bulletins;
        this.employees = employees;
        this.notifications = notifications;
        this.images = images;
        this.people = people;
        this.mapper = mapper;
        this.time = time;
    }

    @Transactional(readOnly = true)
    public List<BulletinResponse> list(CurrentUser user) {
        Employee me = people.me(user);
        return bulletins.findTop100ByOrderByCreatedAtDescIdDesc().stream().map(b -> toResponse(b, me)).toList();
    }

    @Transactional
    public BulletinResponse create(CurrentUser user, BulletinRequest req) {
        Employee me = people.requireAdminRole(user);
        Bulletin b = new Bulletin();
        b.setCreatedBy(me);
        b.setCreatedAt(time.now());
        fill(b, req);
        bulletins.save(b);
        String text = "📰 New in the bulletin: " + b.getTitle();
        for (Employee p : employees.findByActiveTrue()) {
            if (!p.getId().equals(me.getId())) notifications.send(p, null, NotificationType.BULLETIN, text);
        }
        return toResponse(b, me);
    }

    @Transactional
    public BulletinResponse update(CurrentUser user, Long id, BulletinRequest req) {
        Employee me = people.requireAdminRole(user);
        Bulletin b = get(id);
        fill(b, req);
        return toResponse(b, me);
    }

    @Transactional
    public void delete(CurrentUser user, Long id) {
        people.requireAdminRole(user);
        Bulletin b = get(id);
        Long imageId = b.getImageId();
        bulletins.delete(b);
        bulletins.flush();
        images.delete(imageId);
    }

    private Bulletin get(Long id) {
        return bulletins.findById(id).orElseThrow(() -> NotFoundException.of("Bulletin post"));
    }

    private void fill(Bulletin b, BulletinRequest req) {
        b.setTitle(req.title().strip());
        b.setPoints(String.join("\n", lines(req.points())));
        boolean newImage = req.image() != null && !req.image().isBlank();
        if (newImage) {
            Long old = b.getImageId();
            b.setImageId(images.store(req.image(), IMAGE_SIDE));
            images.delete(old);
        } else if (Boolean.TRUE.equals(req.removeImage()) && b.getImageId() != null) {
            Long old = b.getImageId();
            b.setImageId(null);
            images.delete(old);
        }
        if (b.getImageId() == null) throw new BadRequestException("Add a picture");
        b.setUpdatedAt(time.now());
    }

    /** The points, one per line, without empty lines or typed bullets ("-", "*", "•"). */
    private static List<String> lines(String text) {
        if (text == null) return List.of();
        return Arrays.stream(text.split("\\R")).map(l -> l.strip().replaceFirst("^[-*•]\\s*", "").strip())
                .filter(l -> !l.isEmpty()).toList();
    }

    private BulletinResponse toResponse(Bulletin b, Employee me) {
        return new BulletinResponse(b.getId(), b.getTitle(), lines(b.getPoints()), b.getImageId(),
                b.getCreatedBy() == null ? null : mapper.toRef(b.getCreatedBy()), b.getCreatedAt(), me.isAdmin());
    }
}
