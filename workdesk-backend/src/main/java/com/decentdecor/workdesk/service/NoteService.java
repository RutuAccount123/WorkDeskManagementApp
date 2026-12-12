package com.decentdecor.workdesk.service;

import com.decentdecor.workdesk.dto.note.NoteRequest;
import com.decentdecor.workdesk.dto.note.NoteResponse;
import com.decentdecor.workdesk.dto.note.NoteSendRequest;
import com.decentdecor.workdesk.dto.note.ReceivedNoteResponse;
import com.decentdecor.workdesk.entity.Employee;
import com.decentdecor.workdesk.entity.Note;
import com.decentdecor.workdesk.entity.NoteShare;
import com.decentdecor.workdesk.entity.enums.NotificationType;
import com.decentdecor.workdesk.exception.BadRequestException;
import com.decentdecor.workdesk.exception.NotFoundException;
import com.decentdecor.workdesk.mapper.EmployeeMapper;
import com.decentdecor.workdesk.repository.NoteRepository;
import com.decentdecor.workdesk.repository.NoteShareRepository;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.support.People;
import com.decentdecor.workdesk.util.OfficeTime;
import com.decentdecor.workdesk.util.Texts;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Personal notes. Everyone has their own notepad: only the owner can see, change or delete their notes; there is no
 * admin view, and every lookup is by the signed-in person. A note can be sent as a copy (as it is at that moment) to
 * other Work Desk people with a message; they get a notification and find it under Notes -> Received, where they can
 * save it to their own notes. Sending does not give access to the sender's other notes or to later changes.
 */
@Service
public class NoteService {
    private final NoteRepository notes;
    private final NoteShareRepository shares;
    private final NotificationService notifications;
    private final People people;
    private final EmployeeMapper mapper;
    private final OfficeTime time;

    public NoteService(NoteRepository notes, NoteShareRepository shares, NotificationService notifications, People people,
                       EmployeeMapper mapper, OfficeTime time) {
        this.notes = notes;
        this.shares = shares;
        this.notifications = notifications;
        this.people = people;
        this.mapper = mapper;
        this.time = time;
    }

    // ------------------------------------------------------------ my notes

    @Transactional(readOnly = true)
    public List<NoteResponse> mine(CurrentUser user) {
        return notes.findByOwnerIdOrderByPinnedDescUpdatedAtDesc(people.me(user).getId()).stream().map(NoteService::toResponse).toList();
    }

    @Transactional
    public NoteResponse create(CurrentUser user, NoteRequest req) {
        Note n = new Note();
        n.setOwner(people.me(user));
        n.setCreatedAt(time.now());
        fill(n, req);
        return toResponse(notes.save(n));
    }

    @Transactional
    public NoteResponse update(CurrentUser user, Long id, NoteRequest req) {
        Note n = own(user, id);
        fill(n, req);
        return toResponse(n);
    }

    @Transactional
    public void delete(CurrentUser user, Long id) {
        notes.delete(own(user, id));
    }

    /** Sends a copy of my note to each person, with a notification. */
    @Transactional
    public int send(CurrentUser user, Long id, NoteSendRequest req) {
        Employee me = people.me(user);
        Note n = own(user, id);
        String message = Texts.trimToEmpty(req.message());
        Instant now = time.now();
        int sent = 0;
        for (Long toId : new LinkedHashSet<>(req.toIds())) {
            if (toId == null) continue;
            Employee to = people.get(toId);
            if (to.getId().equals(me.getId())) throw new BadRequestException("Choose other people, not yourself");
            if (!to.isActive()) throw new BadRequestException(to.getFullName() + " is not active");
            NoteShare s = new NoteShare();
            s.setFrom(me);
            s.setTo(to);
            s.setTitle(n.getTitle());
            s.setBody(n.getBody());
            s.setMessage(message);
            s.setSentAt(now);
            shares.save(s);
            notifications.send(to, null, NotificationType.NOTE_RECEIVED, me.getFullName() + " sent you a note"
                    + (n.getTitle().isBlank() ? "" : ": \u201c" + n.getTitle() + "\u201d") + " (see Notes \u2192 Received)");
            sent++;
        }
        if (sent == 0) throw new BadRequestException("Choose who to send it to");
        return sent;
    }

    // ------------------------------------------------------------ notes sent to me

    @Transactional(readOnly = true)
    public List<ReceivedNoteResponse> received(CurrentUser user) {
        return shares.findByToIdOrderBySentAtDesc(people.me(user).getId()).stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Long> unread(CurrentUser user) {
        return Map.of("unread", shares.countByToIdAndReadAtIsNull(people.me(user).getId()));
    }

    @Transactional
    public ReceivedNoteResponse markRead(CurrentUser user, Long id) {
        NoteShare s = received(user, id);
        if (s.getReadAt() == null) s.setReadAt(time.now());
        return toResponse(s);
    }

    /** Saves a received note as one of my own notes (I can then change it). */
    @Transactional
    public NoteResponse saveToMine(CurrentUser user, Long id) {
        NoteShare s = received(user, id);
        if (s.getReadAt() == null) s.setReadAt(time.now());
        String from = s.getFrom() == null ? "someone" : s.getFrom().getFullName();
        String title = s.getTitle().isBlank() ? "Note from " + from : s.getTitle();
        return create(user, new NoteRequest(title.length() > 200 ? title.substring(0, 200) : title, s.getBody(), false));
    }

    @Transactional
    public void deleteReceived(CurrentUser user, Long id) {
        shares.delete(received(user, id));
    }

    // ------------------------------------------------------------ helpers

    private Note own(CurrentUser user, Long id) {
        return notes.findByIdAndOwnerId(id, people.me(user).getId()).orElseThrow(() -> NotFoundException.of("Note"));
    }

    private NoteShare received(CurrentUser user, Long id) {
        return shares.findByIdAndToId(id, people.me(user).getId()).orElseThrow(() -> NotFoundException.of("Note"));
    }

    private void fill(Note n, NoteRequest req) {
        String title = Texts.trimToEmpty(req.title());
        String body = req.body() == null ? "" : req.body().strip();
        if (title.isEmpty() && body.isEmpty()) throw new BadRequestException("Write a title or some text");
        n.setTitle(title);
        n.setBody(body);
        if (req.pinned() != null) n.setPinned(req.pinned());
        n.setUpdatedAt(time.now());
    }

    private static NoteResponse toResponse(Note n) {
        return new NoteResponse(n.getId(), n.getTitle(), n.getBody(), n.isPinned(), n.getCreatedAt(), n.getUpdatedAt());
    }

    private ReceivedNoteResponse toResponse(NoteShare s) {
        return new ReceivedNoteResponse(s.getId(), s.getFrom() == null ? null : mapper.toRef(s.getFrom()), s.getTitle(), s.getBody(),
                s.getMessage(), s.getSentAt(), s.getReadAt() != null);
    }
}
