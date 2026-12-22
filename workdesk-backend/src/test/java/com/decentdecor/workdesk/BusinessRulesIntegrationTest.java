package com.decentdecor.workdesk;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;

import com.decentdecor.workdesk.service.SchedulerService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.ResultActions;

/**
 * The business rules end to end (HTTP → controller → service → JPA → PostgreSQL):
 * review flow, own work, task filters, daily & weekly copies, holidays, FMS runs, reports, notifications.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class BusinessRulesIntegrationTest {

    @DynamicPropertySource
    static void db(DynamicPropertyRegistry r) {
        TestDatabase.register(r);
    }

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired SchedulerService scheduler;
    @Autowired com.decentdecor.workdesk.service.CompanyEventService companyEvents;
    @Autowired com.decentdecor.workdesk.util.OfficeTime officeTime;

    static final ZoneId OFFICE = ZoneId.of("Asia/Kolkata");
    String admin;

    @BeforeEach
    void signInAdmin() throws Exception {
        admin = login("admin@company.com", "Admin@123");
    }

    // ================================================================ helpers

    record Person(long id, String token, String name) {}

    String login(String email, String password) throws Exception {
        return read(mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json(Map.of("email", email, "password", password)))).andExpect(status().isOk()).andReturn()).get("token").asText();
    }

    Person person(String name) throws Exception {
        String email = name.toLowerCase().replace(' ', '.') + "." + UUID.randomUUID().toString().substring(0, 8) + "@company.com";
        JsonNode e = read(call(admin, post("/api/employees"), Map.of("fullName", name, "email", email, "password", "Start@1234",
                "role", "EMPLOYEE", "department", "Purchase")).andExpect(status().isCreated()).andReturn());
        return new Person(e.get("id").asLong(), login(email, "Start@1234"), name);
    }

    ResultActions call(String token, MockHttpServletRequestBuilder b, Object body) throws Exception {
        b.header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON);
        if (body != null) b.content(json(body));
        return mvc.perform(b);
    }

    JsonNode ok(String token, MockHttpServletRequestBuilder b, Object body) throws Exception {
        MvcResult r = call(token, b, body).andReturn();
        assertThat(r.getResponse().getStatus()).as(r.getResponse().getContentAsString()).isBetween(200, 299);
        String text = r.getResponse().getContentAsString();
        return text.isEmpty() ? null : mapper.readTree(text);
    }

    JsonNode read(MvcResult r) throws Exception {
        return mapper.readTree(r.getResponse().getContentAsString());
    }

    String json(Object o) throws Exception {
        return mapper.writeValueAsString(o);
    }

    static Map<String, Object> map(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    /** The newest notification that isn't the daily summary. */
    JsonNode lastNote(String token) throws Exception {
        for (JsonNode n : ok(token, get("/api/notifications"), null)) {
            if (!"DAILY_DIGEST".equals(n.get("type").asText())) return n;
        }
        return null;
    }

    static String localDue(int daysFromNow) {
        return LocalDate.now(OFFICE).plusDays(daysFromNow) + "T18:00";
    }

    // ================================================================ tasks

    @Test
    void assignSubmitSendBackApproveWithNotifications() throws Exception {
        Person assigner = person("Assigner One");
        Person worker = person("Worker Two");
        Person reviewer = person("Reviewer Three");
        JsonNode t = ok(assigner.token(), post("/api/tasks"), map("title", "Collect GST bills", "assigneeId", worker.id(),
                "reviewerId", reviewer.id(), "priority", "HIGH", "dueAt", localDue(3)));
        long id = t.get("id").asLong();
        assertThat(t.at("/reviewer/fullName").asText()).isEqualTo("Reviewer Three");
        assertThat(t.get("dueAt").asText()).endsWith("12:30:00Z");   // 18:00 office time
        assertThat(lastNote(worker.token()).get("message").asText()).contains("Assigner One assigned you: Collect GST bills");
        assertThat(lastNote(reviewer.token()).get("type").asText()).isEqualTo("REVIEW_ASSIGNED");

        call(worker.token(), post("/api/tasks/" + id + "/status"), map("status", "COMPLETED")).andExpect(status().isForbidden());
        ok(worker.token(), post("/api/tasks/" + id + "/status"), map("status", "IN_PROGRESS"));
        ok(worker.token(), post("/api/tasks/" + id + "/status"), map("status", "SUBMITTED"));
        assertThat(ok(reviewer.token(), get("/api/tasks?scope=review"), null).findValuesAsText("title")).contains("Collect GST bills");

        call(reviewer.token(), post("/api/tasks/" + id + "/status"), map("status", "REOPENED")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Please add a comment explaining what needs to be redone"));
        ok(reviewer.token(), post("/api/tasks/" + id + "/status"), map("status", "REOPENED", "comment", "Add October bills"));
        assertThat(lastNote(worker.token()).get("message").asText()).contains("sent back").contains("Add October bills");

        ok(worker.token(), post("/api/tasks/" + id + "/status"), map("status", "IN_PROGRESS"));
        ok(worker.token(), post("/api/tasks/" + id + "/status"), map("status", "SUBMITTED"));
        JsonNode done = ok(reviewer.token(), post("/api/tasks/" + id + "/status"), map("status", "COMPLETED"));
        assertThat(done.get("status").asText()).isEqualTo("COMPLETED");
        assertThat(lastNote(assigner.token()).get("message").asText()).contains("approved \"Collect GST bills\" (Worker Two)");

        List<String> flow = new ArrayList<>();
        ok(assigner.token(), get("/api/tasks/" + id + "/activity"), null).forEach(a -> {
            if (!a.get("toStatus").isNull()) flow.add(a.get("toStatus").asText());
        });
        assertThat(flow).containsExactly("TODO", "IN_PROGRESS", "SUBMITTED", "REOPENED", "IN_PROGRESS", "SUBMITTED", "COMPLETED");
    }

    @Test
    void reviewerRulesAndOwnWork() throws Exception {
        Person a = person("Owner Four");
        Person b = person("Other Five");
        call(a.token(), post("/api/tasks"), map("title", "X", "assigneeId", b.id(), "reviewerId", b.id()))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("The person doing the task cannot also review it"));
        assertThat(ok(a.token(), post("/api/tasks"), map("title", "X", "assigneeId", b.id())).at("/reviewer/id").asLong()).isEqualTo(a.id());

        JsonNode own = ok(a.token(), post("/api/tasks"), map("title", "Petty cash", "status", "COMPLETED"));
        assertThat(own.get("status").asText()).isEqualTo("COMPLETED");
        assertThat(own.get("selfAdded").asBoolean()).isTrue();
        assertThat(own.get("reviewer").isNull()).isTrue();
        JsonNode back = ok(a.token(), post("/api/tasks/" + own.get("id").asLong() + "/status"), map("status", "IN_PROGRESS"));
        assertThat(back.get("completedAt").isNull()).isTrue();
        assertThat(ok(a.token(), post("/api/tasks"), map("title", "Salary", "status", "COMPLETED", "reviewerId", b.id()))
                .get("status").asText()).isEqualTo("TODO");
    }

    @Test
    void aTaskCanShowInToDoEveryDayUntilItIsDue() throws Exception {
        Person a = person("Daily Shower");
        Person b = person("Daily Doer");
        String due = java.time.LocalDate.now().plusDays(2) + "T18:00";
        JsonNode t = ok(a.token(), post("/api/tasks"), map("title", "Site measurement", "assigneeId", b.id(), "dueAt", due, "showDaily", true));
        assertThat(t.get("showDaily").asBoolean()).isTrue();
        // without a due date there is nothing to count down to
        assertThat(ok(a.token(), post("/api/tasks"), map("title", "No date", "assigneeId", b.id(), "showDaily", true))
                .get("showDaily").asBoolean()).isFalse();
        assertThat(ok(a.token(), post("/api/tasks"), map("title", "Plain", "assigneeId", b.id(), "dueAt", due))
                .get("showDaily").asBoolean()).isFalse();
        // editing keeps it unless it is changed; removing the due date turns it off
        long id = t.get("id").asLong();
        assertThat(ok(admin, put("/api/tasks/" + id), map("title", "Site measurement", "dueAt", due)).get("showDaily").asBoolean()).isTrue();
        assertThat(ok(admin, put("/api/tasks/" + id), map("title", "Site measurement", "dueAt", due, "showDaily", false))
                .get("showDaily").asBoolean()).isFalse();
        ok(admin, put("/api/tasks/" + id), map("title", "Site measurement", "dueAt", due, "showDaily", true));
        assertThat(ok(admin, put("/api/tasks/" + id), map("title", "Site measurement")).get("showDaily").asBoolean()).isFalse();
    }

    @Test
    void editDeleteAndComments() throws Exception {
        Person a = person("Editor Six");
        Person b = person("Doer Seven");
        Person c = person("Outsider Eight");
        long id = ok(a.token(), post("/api/tasks"), map("title", "Plywood rate", "assigneeId", b.id())).get("id").asLong();
        // only admins edit and delete: not the person doing it, and not the person who assigned it
        call(b.token(), put("/api/tasks/" + id), map("title", "Hack")).andExpect(status().isForbidden());
        call(a.token(), put("/api/tasks/" + id), map("title", "Changed by creator")).andExpect(status().isForbidden());
        call(admin, put("/api/tasks/" + id), map("title", " ")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("title: must not be blank"));
        JsonNode upd = ok(admin, put("/api/tasks/" + id), map("title", "Plywood rate v2", "priority", "URGENT", "assigneeId", b.id()));
        assertThat(upd.get("priority").asText()).isEqualTo("URGENT");

        ok(a.token(), post("/api/tasks/" + id + "/comments"), map("comment", "Need it by Friday"));
        assertThat(lastNote(b.token()).get("message").asText()).contains("commented on \"Plywood rate v2\": Need it by Friday");
        call(c.token(), get("/api/tasks/" + id), null).andExpect(status().isNotFound());
        call(c.token(), delete("/api/tasks/" + id), null).andExpect(status().isNotFound());
        call(a.token(), delete("/api/tasks/" + id), null).andExpect(status().isForbidden());
        call(admin, delete("/api/tasks/" + id), null).andExpect(status().isNoContent());
        call(admin, get("/api/tasks/" + id), null).andExpect(status().isNotFound());
    }

    @Test
    void aTicketIsAlsoATaskForThePersonItIsRaisedTo() throws Exception {
        Person boss = person("Ticket Task Boss");
        Person worker = person("Ticket Task Worker");
        Person expert = person("Ticket Task Expert");
        long id = ok(boss.token(), post("/api/tasks"), map("title", "Check vendor bills", "assigneeId", worker.id(),
                "priority", "HIGH", "dueAt", localDue(2))).get("id").asLong();

        // raising the ticket puts a task in the expert's own list, due with the task and as urgent
        long ticketId = ok(worker.token(), post("/api/tasks/" + id + "/tickets"),
                map("assignedToId", expert.id(), "note", "Please check the GST on these")).get("id").asLong();
        JsonNode mine = ok(expert.token(), get("/api/tasks?scope=assigned"), null);
        JsonNode ticketTask = null;
        for (JsonNode t : mine) if (t.path("fromTicket").path("ticketId").asLong() == ticketId) ticketTask = t;
        assertThat(ticketTask).isNotNull();
        assertThat(ticketTask.get("title").asText()).isEqualTo("Ticket: Check vendor bills");
        assertThat(ticketTask.get("priority").asText()).isEqualTo("HIGH");
        assertThat(ticketTask.get("status").asText()).isEqualTo("TODO");
        assertThat(ticketTask.at("/fromTicket/task/id").asLong()).isEqualTo(id);
        assertThat(ticketTask.at("/createdBy/id").asLong()).isEqualTo(worker.id());

        // resolving the ticket marks that task done, at the time it was resolved
        ok(expert.token(), post("/api/tickets/" + ticketId + "/resolve"), map("reply", "GST is correct"));
        JsonNode done = ok(expert.token(), get("/api/tasks/" + ticketTask.get("id").asLong()), null);
        assertThat(done.get("status").asText()).isEqualTo("COMPLETED");
        assertThat(done.get("completedAt").isNull()).isFalse();
        assertThat(done.at("/fromTicket/status").asText()).isEqualTo("RESOLVED");

        // the other way round: marking the ticket task done resolves the ticket with the note
        long second = ok(worker.token(), post("/api/tasks/" + id + "/tickets"),
                map("assignedToId", expert.id(), "note", "One more bill")).get("id").asLong();
        long secondTask = -1;
        for (JsonNode t : ok(expert.token(), get("/api/tasks?scope=assigned"), null)) {
            if (t.path("fromTicket").path("ticketId").asLong() == second) secondTask = t.get("id").asLong();
        }
        ok(expert.token(), post("/api/tasks/" + secondTask + "/status"), map("status", "COMPLETED", "comment", "Checked it"));
        JsonNode tickets = ok(worker.token(), get("/api/tasks/" + id + "/tickets"), null);
        JsonNode resolved = null;
        for (JsonNode k : tickets) if (k.get("id").asLong() == second) resolved = k;
        assertThat(resolved.get("status").asText()).isEqualTo("RESOLVED");
        assertThat(resolved.get("reply").asText()).isEqualTo("Checked it");
    }

    @Test
    void ticketRaisedToSomeoneElseLetsThemOpenTheTaskAndResolveIt() throws Exception {
        Person boss = person("Ticket Boss");
        Person worker = person("Ticket Worker");
        Person expert = person("Ticket Expert");
        Person outsider = person("Ticket Outsider");
        JsonNode created = ok(boss.token(), post("/api/tasks"), map("title", "Fix vendor GST mismatch", "assigneeId", worker.id(),
                "priority", "HIGH", "dueAt", localDue(-1)));
        long id = created.get("id").asLong();
        assertThat(created.get("overdue").asBoolean()).isTrue();
        assertThat(created.get("pending").asBoolean()).isFalse();

        // the expert is not part of the task yet
        call(expert.token(), get("/api/tasks/" + id), null).andExpect(status().isNotFound());

        call(worker.token(), post("/api/tasks/" + id + "/tickets"), map("assignedToId", worker.id(), "note", "Help"))
                .andExpect(status().isBadRequest());
        call(worker.token(), post("/api/tasks/" + id + "/tickets"), map("assignedToId", expert.id(), "note", " "))
                .andExpect(status().isBadRequest());
        call(outsider.token(), post("/api/tasks/" + id + "/tickets"), map("assignedToId", expert.id(), "note", "Help"))
                .andExpect(status().isNotFound());

        JsonNode ticket = ok(worker.token(), post("/api/tasks/" + id + "/tickets"),
                map("assignedToId", expert.id(), "note", "Vendor PAN does not match the GSTIN, please check"));
        long ticketId = ticket.get("id").asLong();
        assertThat(ticket.get("status").asText()).isEqualTo("OPEN");
        assertThat(ticket.at("/assignedTo/fullName").asText()).isEqualTo("Ticket Expert");
        assertThat(lastNote(expert.token()).get("type").asText()).isEqualTo("TICKET_RAISED");
        assertThat(lastNote(expert.token()).get("message").asText())
                .contains("Ticket Worker raised a ticket to you on \"Fix vendor GST mismatch\"");

        // the task is now pending: not overdue, not in the overdue list, counted as pending on the dashboard
        JsonNode pendingTask = ok(expert.token(), get("/api/tasks/" + id), null);   // the expert can open it now
        assertThat(pendingTask.get("pending").asBoolean()).isTrue();
        assertThat(pendingTask.get("overdue").asBoolean()).isFalse();
        assertThat(ok(worker.token(), get("/api/tasks?overdue=true"), null).findValuesAsText("title"))
                .doesNotContain("Fix vendor GST mismatch");
        JsonNode dash = ok(worker.token(), get("/api/reports/dashboard"), null);
        assertThat(dash.get("pending").asLong()).isEqualTo(1);
        assertThat(dash.get("overdue").asLong()).isZero();
        assertThat(dash.get("todo").asLong()).isZero();
        assertThat(ok(expert.token(), get("/api/tickets"), null).findValuesAsText("note"))
                .contains("Vendor PAN does not match the GSTIN, please check");
        assertThat(ok(worker.token(), get("/api/tickets?scope=raised&status=OPEN"), null).size()).isEqualTo(1);
        call(worker.token(), get("/api/tickets?scope=all"), null).andExpect(status().isForbidden());
        call(outsider.token(), post("/api/tickets/" + ticketId + "/resolve"), map("reply", "Done")).andExpect(status().isNotFound());

        // an employee the ticket is raised to cannot edit or delete the task (only admins can)
        call(worker.token(), put("/api/tasks/" + id), map("title", "Changed by worker")).andExpect(status().isForbidden());
        call(expert.token(), put("/api/tasks/" + id), map("title", "Changed by expert")).andExpect(status().isForbidden());
        call(expert.token(), delete("/api/tasks/" + id), null).andExpect(status().isForbidden());
        // only the expert can choose "mark done"
        call(worker.token(), post("/api/tickets/" + ticketId + "/done"), map("reply", "Me")).andExpect(status().isForbidden());
        call(expert.token(), post("/api/tickets/" + ticketId + "/resolve"), map("reply", "")).andExpect(status().isBadRequest());

        JsonNode resolved = ok(expert.token(), post("/api/tickets/" + ticketId + "/resolve"), map("reply", "Corrected the GSTIN"));
        assertThat(resolved.get("status").asText()).isEqualTo("RESOLVED");
        assertThat(resolved.at("/resolvedBy/fullName").asText()).isEqualTo("Ticket Expert");
        assertThat(lastNote(worker.token()).get("type").asText()).isEqualTo("TICKET_RESOLVED");
        call(expert.token(), post("/api/tickets/" + ticketId + "/resolve"), map("reply", "Again")).andExpect(status().isBadRequest());

        assertThat(resolved.get("taskDone").asBoolean()).isFalse();
        call(expert.token(), post("/api/tickets/" + ticketId + "/done"), map("reply", "Late")).andExpect(status().isBadRequest());

        // resolved: back to its own status, and overdue again
        JsonNode back = ok(worker.token(), get("/api/tasks/" + id), null);
        assertThat(back.get("pending").asBoolean()).isFalse();
        assertThat(back.get("overdue").asBoolean()).isTrue();
        assertThat(back.get("status").asText()).isEqualTo("TODO");
        assertThat(ok(worker.token(), get("/api/tasks?overdue=true"), null).findValuesAsText("title"))
                .contains("Fix vendor GST mismatch");

        assertThat(ok(boss.token(), get("/api/tasks/" + id + "/tickets"), null).size()).isEqualTo(1);
        assertThat(ok(boss.token(), get("/api/tasks/" + id + "/activity"), null).findValuesAsText("action"))
                .contains("TICKET_RAISED", "TICKET_RESOLVED");
        assertThat(ok(admin, get("/api/tickets?scope=all"), null).findValuesAsText("note"))
                .contains("Vendor PAN does not match the GSTIN, please check");
    }

    @Test
    void ticketPersonCanFinishTheTaskThemselves() throws Exception {
        Person boss = person("Done Boss");
        Person worker = person("Done Worker");
        Person expert = person("Done Expert");
        long id = ok(boss.token(), post("/api/tasks"), map("title", "Release vendor payment", "assigneeId", worker.id()))
                .get("id").asLong();
        long ticketId = ok(worker.token(), post("/api/tasks/" + id + "/tickets"),
                map("assignedToId", expert.id(), "note", "I cannot approve payments, please do it")).get("id").asLong();
        call(expert.token(), post("/api/tickets/" + ticketId + "/done"), map("reply", " ")).andExpect(status().isBadRequest());

        JsonNode closed = ok(expert.token(), post("/api/tickets/" + ticketId + "/done"), map("reply", "Payment released"));
        assertThat(closed.get("status").asText()).isEqualTo("RESOLVED");
        assertThat(closed.get("taskDone").asBoolean()).isTrue();

        // the task moved to the expert and is done; it is not sent back to the worker
        JsonNode t = ok(expert.token(), get("/api/tasks/" + id), null);
        assertThat(t.get("status").asText()).isEqualTo("COMPLETED");
        assertThat(t.at("/assignee/fullName").asText()).isEqualTo("Done Expert");
        assertThat(t.get("pending").asBoolean()).isFalse();
        assertThat(ok(expert.token(), get("/api/tasks?scope=assigned&status=COMPLETED"), null).findValuesAsText("title"))
                .contains("Release vendor payment");
        assertThat(ok(worker.token(), get("/api/tasks?scope=assigned"), null).findValuesAsText("title"))
                .doesNotContain("Release vendor payment");
        assertThat(lastNote(worker.token()).get("message").asText()).contains("Done Expert finished \"Release vendor payment\"");
        assertThat(ok(expert.token(), get("/api/tickets?status=RESOLVED"), null).findValuesAsText("note"))
                .contains("I cannot approve payments, please do it");
    }

    @Test
    void employeeAsksAdminToStopARepeatingTaskAndTheTicketCopyStays() throws Exception {
        Person p = person("Repeat Asker");
        long tplId = ok(admin, post("/api/recurring"), map("title", "Daily stock count", "frequency", "DAILY", "assigneeId", p.id()))
                .get("id").asLong();
        call(p.token(), patch("/api/recurring/" + tplId + "/active?value=false"), null).andExpect(status().isForbidden());

        java.time.Instant tomorrow = LocalDate.now(OFFICE).plusDays(1).atStartOfDay(OFFICE).toInstant();
        JsonNode future = null;
        for (JsonNode t : ok(admin, get("/api/tasks?assigneeId=" + p.id()), null)) {
            if (t.get("recurringTemplateId").asLong() == tplId && java.time.Instant.parse(t.get("dueAt").asText()).isAfter(tomorrow)) {
                future = t;
                break;
            }
        }
        assertThat(future).isNotNull();
        long futureId = future.get("id").asLong();
        // the employee finds the same copy in their own list (the screen raises the ticket on it)
        assertThat(ok(p.token(), get("/api/tasks?scope=assigned"), null).findValuesAsText("id")).contains(String.valueOf(futureId));
        JsonNode me = ok(admin, get("/api/auth/me"), null);
        long ticketId = ok(p.token(), post("/api/tasks/" + futureId + "/tickets"),
                map("assignedToId", me.get("id").asLong(), "note", "Please stop this repeating task")).get("id").asLong();

        ok(admin, patch("/api/recurring/" + tplId + "/active?value=false"), null);
        ok(admin, get("/api/tasks/" + futureId), null);   // the copy with the ticket was not removed
        ok(admin, post("/api/tickets/" + ticketId + "/resolve"), map("reply", "Stopped it"));
        assertThat(lastNote(p.token()).get("type").asText()).isEqualTo("TICKET_RESOLVED");
    }

    @Test
    void personalLeaveStopsRepeatingCopiesAndTasksWaitForTheEmployeesDecision() throws Exception {
        Person p = person("Leave Taker");
        Person boss = person("Leave Boss");
        LocalDate today = LocalDate.now(OFFICE);
        LocalDate yesterday = today.minusDays(1);
        long tplId = ok(admin, post("/api/recurring"), map("title", "Daily leave check", "frequency", "DAILY", "assigneeId", p.id()))
                .get("id").asLong();
        // one-off tasks due yesterday (a leave day) and today
        long late = ok(boss.token(), post("/api/tasks"), map("title", "Due on leave A", "assigneeId", p.id(),
                "dueAt", yesterday + "T11:00")).get("id").asLong();
        long late2 = ok(boss.token(), post("/api/tasks"), map("title", "Due on leave B", "assigneeId", p.id(),
                "dueAt", yesterday + "T12:00")).get("id").asLong();
        assertThat(ok(p.token(), get("/api/tasks/" + late), null).get("overdue").asBoolean()).isTrue();

        // employees do not add leave directly: they apply, and it is added when approved
        call(p.token(), post("/api/leaves"), map("employeeId", p.id(), "startDate", today.toString(), "endDate", today.plusDays(2).toString()))
                .andExpect(status().isBadRequest());
        call(p.token(), post("/api/leaves"), map("employeeId", boss.id(), "startDate", today.toString(), "endDate", today.toString()))
                .andExpect(status().isBadRequest());
        call(admin, post("/api/leaves"), map("employeeId", p.id(), "startDate", today.toString(), "endDate", yesterday.toString()))
                .andExpect(status().isBadRequest());
        long leaveId = ok(admin, post("/api/leaves"), map("employeeId", p.id(), "startDate", yesterday.toString(),
                "endDate", today.plusDays(2).toString(), "reason", "Family function")).get("id").asLong();
        call(admin, post("/api/leaves"), map("employeeId", p.id(), "startDate", today.toString(), "endDate", today.toString()))
                .andExpect(status().isBadRequest());   // overlaps
        assertThat(lastNote(p.token()).get("type").asText()).isEqualTo("LEAVE_ADDED");
        assertThat(ok(p.token(), get("/api/leaves"), null).size()).isEqualTo(1);

        // no repeating copies on the leave days; the task due on leave is not overdue
        java.time.Instant leaveEnd = today.plusDays(3).atStartOfDay(OFFICE).toInstant();
        for (JsonNode t : ok(admin, get("/api/tasks?assigneeId=" + p.id()), null)) {
            if (t.get("recurringTemplateId").isNull()) continue;
            assertThat(java.time.Instant.parse(t.get("dueAt").asText())).isAfterOrEqualTo(leaveEnd);
        }
        JsonNode onLeave = ok(p.token(), get("/api/tasks/" + late), null);
        assertThat(onLeave.get("onLeave").asBoolean()).isTrue();
        assertThat(onLeave.get("overdue").asBoolean()).isFalse();
        assertThat(ok(p.token(), get("/api/tasks?overdue=true"), null).findValuesAsText("title")).doesNotContain("Due on leave A");
        call(admin, post("/api/recurring/" + tplId + "/generate-now"), null).andExpect(status().isBadRequest());

        // the employee decides: allow = new date (not in the past, not on leave), deny = skip
        call(boss.token(), post("/api/tasks/" + late + "/leave-decision"), map("decision", "ALLOW", "dueAt", today.plusDays(4) + "T18:00"))
                .andExpect(status().isForbidden());
        call(p.token(), post("/api/tasks/" + late + "/leave-decision"), map("decision", "ALLOW", "dueAt", yesterday + "T18:00"))
                .andExpect(status().isBadRequest());
        call(p.token(), post("/api/tasks/" + late + "/leave-decision"), map("decision", "ALLOW", "dueAt", today.plusDays(1) + "T18:00"))
                .andExpect(status().isBadRequest());   // still on leave then
        JsonNode moved = ok(p.token(), post("/api/tasks/" + late + "/leave-decision"),
                map("decision", "ALLOW", "dueAt", today.plusDays(4) + "T18:00"));
        assertThat(moved.get("onLeave").asBoolean()).isFalse();
        assertThat(moved.get("status").asText()).isEqualTo("TODO");
        assertThat(lastNote(boss.token()).get("message").asText()).contains("was on leave and moved \"Due on leave A\"");
        JsonNode skipped = ok(p.token(), post("/api/tasks/" + late2 + "/leave-decision"), map("decision", "DENY", "note", "No longer needed"));
        assertThat(skipped.get("status").asText()).isEqualTo("CANCELLED");
        assertThat(lastNote(boss.token()).get("message").asText()).contains("skipped \"Due on leave B\"");

        // removing the leave makes the repeating copies again
        ok(admin, delete("/api/leaves/" + leaveId), null);
        boolean todayCopy = false;
        for (JsonNode t : ok(admin, get("/api/tasks?assigneeId=" + p.id()), null)) {
            if (!t.get("recurringTemplateId").isNull()
                    && java.time.Instant.parse(t.get("dueAt").asText()).atZone(OFFICE).toLocalDate().equals(today)) todayCopy = true;
        }
        assertThat(todayCopy || today.getDayOfWeek() == DayOfWeek.SUNDAY).isTrue();
    }

    @Test
    void onlyAdminsChangeALeaveSoTheEmployeeAsksWithATicket() throws Exception {
        Person p = person("Leave Self");
        LocalDate today = LocalDate.now(OFFICE);
        JsonNode leave = ok(admin, post("/api/leaves"), map("employeeId", p.id(), "startDate", today.plusDays(5).toString(),
                "endDate", today.plusDays(6).toString(), "reason", "Wedding"));
        long leaveId = leave.get("id").asLong();

        // only admins edit or remove it
        call(p.token(), put("/api/leaves/" + leaveId), map("employeeId", p.id(), "startDate", today.plusDays(5).toString(),
                "endDate", today.plusDays(8).toString())).andExpect(status().isForbidden());
        call(p.token(), delete("/api/leaves/" + leaveId), null).andExpect(status().isForbidden());

        // so the employee raises a ticket about the leave to an admin
        long adminId = ok(admin, get("/api/auth/me"), null).get("id").asLong();
        Person other = person("Leave Other");
        call(p.token(), post("/api/leaves/" + leaveId + "/tickets"), map("assignedToId", other.id(), "note", "Change it"))
                .andExpect(status().isBadRequest());   // must be an admin
        call(other.token(), post("/api/leaves/" + leaveId + "/tickets"), map("assignedToId", adminId, "note", "Change it"))
                .andExpect(status().isNotFound());     // not their leave
        JsonNode ticket = ok(p.token(), post("/api/leaves/" + leaveId + "/tickets"),
                map("assignedToId", adminId, "note", "Please make it 3 days, till the 8th"));
        assertThat(ticket.get("task").isNull()).isTrue();
        assertThat(ticket.get("subject").asText()).startsWith("Leave ");
        assertThat(ticket.get("leaveId").asLong()).isEqualTo(leaveId);
        assertThat(ok(admin, get("/api/tickets"), null).findValuesAsText("note")).contains("Please make it 3 days, till the 8th");

        JsonNode changed = ok(admin, put("/api/leaves/" + leaveId), map("employeeId", p.id(), "startDate", today.plusDays(5).toString(),
                "endDate", today.plusDays(8).toString(), "reason", "Wedding"));
        assertThat(changed.get("endDate").asText()).isEqualTo(today.plusDays(8).toString());
        call(admin, post("/api/tickets/" + ticket.get("id").asLong() + "/done"), map("reply", "x")).andExpect(status().isBadRequest());
        ok(admin, post("/api/tickets/" + ticket.get("id").asLong() + "/resolve"), map("reply", "Changed to 3 days"));
        assertThat(lastNote(p.token()).get("type").asText()).isEqualTo("TICKET_RESOLVED");

        // removing the leave keeps the ticket (it just no longer points to the leave)
        ok(admin, delete("/api/leaves/" + leaveId), null);
        JsonNode kept = ok(p.token(), get("/api/tickets?scope=raised&status=RESOLVED"), null).get(0);
        assertThat(kept.get("subject").asText()).startsWith("Leave ");
        assertThat(kept.get("leaveId").isNull()).isTrue();
    }

    @Test
    void listFilters() throws Exception {
        Person a = person("Lister Nine");
        Person b = person("Helper Ten");
        ok(a.token(), post("/api/tasks"), map("title", "Unique zebra report", "assigneeId", b.id(), "priority", "URGENT"));
        ok(a.token(), post("/api/tasks"), map("title", "My own thing"));
        assertThat(ok(a.token(), get("/api/tasks?scope=created"), null).findValuesAsText("title")).containsExactly("Unique zebra report");
        assertThat(ok(a.token(), get("/api/tasks"), null).findValuesAsText("title")).containsExactly("My own thing");
        assertThat(ok(admin, get("/api/tasks?q=ZEBRA"), null).findValuesAsText("title")).containsExactly("Unique zebra report");
        JsonNode urgent = ok(admin, get("/api/tasks?priority=URGENT&assigneeId=" + b.id()), null);
        assertThat(urgent.size()).isEqualTo(1);
        call(admin, get("/api/tasks?scope=everything"), null).andExpect(status().isBadRequest());
    }

    // ================================================================ daily & weekly, holidays

    @Test
    void dailyCopiesNeverOnSundayAndPauseRemovesFuture() throws Exception {
        Person p = person("Daily Eleven");
        JsonNode tpl = ok(admin, post("/api/recurring"), map("title", "Cash book " + p.id(), "assigneeId", p.id(),
                "frequency", "DAILY", "dueTime", "11:00", "estimatedHours", 2.5));
        assertThat(tpl.get("dueTime").asText()).isEqualTo("11:00:00");
        assertThat(tpl.get("estimatedHours").asDouble()).isEqualTo(2.5);
        JsonNode copies = ok(admin, get("/api/tasks?assigneeId=" + p.id()), null);
        long expected = 0;
        for (int i = 0; i < 7; i++) if (LocalDate.now(OFFICE).plusDays(i).getDayOfWeek() != DayOfWeek.SUNDAY) expected++;
        assertThat(copies.size()).isEqualTo((int) expected);   // test database has no holidays in the next week
        copies.forEach(c -> {
            assertThat(c.get("repeat").asText()).isEqualTo("DAILY");
            assertThat(c.get("estimatedHours").asDouble()).isEqualTo(2.5);
        });

        ok(admin, patch("/api/recurring/" + tpl.get("id").asLong() + "/active?value=false"), null);
        LocalDate tomorrow = LocalDate.now(OFFICE).plusDays(1);
        JsonNode left = ok(admin, get("/api/tasks?assigneeId=" + p.id() + "&workFrom=" + tomorrow), null);
        assertThat(left.size()).isZero();

        call(admin, post("/api/recurring"), map("title", "W", "assigneeId", p.id(), "frequency", "WEEKLY", "dayOfWeek", "SUNDAY"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("Sunday is the weekly off. Choose Monday to Saturday."));
    }

    @Test
    void monthlyAndYearlyScheduledTasksUseStartTimeAndDuration() throws Exception {
        Person p = person("Monthly Scheduled");
        var holidays = ok(admin, get("/api/holidays"), null).findValuesAsText("date");
        LocalDate occurrence = LocalDate.now(OFFICE).plusDays(1);
        for (int i = 0; i < 7 && (occurrence.getDayOfWeek() == DayOfWeek.SUNDAY || holidays.contains(occurrence.toString())); i++) {
            occurrence = occurrence.plusDays(1);
        }

        JsonNode template = ok(admin, post("/api/recurring"), map(
                "title", "Monthly check " + p.id(),
                "assigneeId", p.id(),
                "frequency", "MONTHLY",
                "startDate", occurrence.toString(),
                "scheduledTime", "09:30",
                "durationMinutes", 20));
        assertThat(template.get("frequency").asText()).isEqualTo("MONTHLY");
        assertThat(template.get("scheduledTime").asText()).isEqualTo("09:30:00");
        assertThat(template.get("durationMinutes").asInt()).isEqualTo(20);
        JsonNode yearlyTemplate = ok(admin, post("/api/recurring"), map(
                "title", "Yearly check " + p.id(),
                "assigneeId", p.id(),
                "frequency", "YEARLY",
                "startDate", occurrence.toString(),
                "scheduledTime", "09:30",
                "durationMinutes", 20));
        assertThat(yearlyTemplate.get("frequency").asText()).isEqualTo("YEARLY");

        JsonNode tasks = ok(admin, get("/api/tasks?assigneeId=" + p.id() + "&workFrom=" + occurrence + "&workTo=" + occurrence), null);
        assertThat(tasks).hasSize(2);
        assertThat(tasks.findValuesAsText("repeat")).containsExactlyInAnyOrder("MONTHLY", "YEARLY");
        tasks.forEach(task -> {
            assertThat(java.time.Instant.parse(task.get("scheduledAt").asText()).atZone(OFFICE).toLocalTime().toString()).isEqualTo("09:30");
            assertThat(java.time.Duration.between(
                    java.time.Instant.parse(task.get("scheduledAt").asText()),
                    java.time.Instant.parse(task.get("dueAt").asText())).toMinutes()).isEqualTo(20);
        });
    }

    @Test
    void upcomingWorkStartedTodayShowsTodayAndFinishedWorkShowsWhenItWasDone() throws Exception {
        Person assigner = person("Early Assigner");
        Person worker = person("Early Worker");
        LocalDate today = LocalDate.now(OFFICE);
        long id = ok(assigner.token(), post("/api/tasks"), map("title", "Start early " + worker.id(), "assigneeId", worker.id(),
                "dueAt", localDue(10))).get("id").asLong();
        String todayList = "/api/tasks?workFrom=" + today + "&workTo=" + today;
        assertThat(ok(worker.token(), get(todayList), null).findValuesAsText("id")).doesNotContain(String.valueOf(id));

        JsonNode started = ok(worker.token(), post("/api/tasks/" + id + "/status"), map("status", "IN_PROGRESS"));
        assertThat(java.time.Instant.parse(started.get("startedAt").asText()).atZone(OFFICE).toLocalDate()).isEqualTo(today);
        assertThat(ok(worker.token(), get(todayList), null).findValuesAsText("id")).contains(String.valueOf(id));
        // not on its old due day any more
        LocalDate due = java.time.Instant.parse(started.get("dueAt").asText()).atZone(OFFICE).toLocalDate();
        assertThat(ok(worker.token(), get("/api/tasks?workFrom=" + due + "&workTo=" + due), null).findValuesAsText("id"))
                .doesNotContain(String.valueOf(id));
        // ... unless the calendar asks for work scheduled on that day too
        assertThat(ok(worker.token(), get("/api/tasks?workFrom=" + due + "&workTo=" + due + "&withPlanned=true"), null)
                .findValuesAsText("id")).contains(String.valueOf(id));
    }

    @Test
    void anUpcomingMonthlyDayCanBeOpenedFromTheCalendar() throws Exception {
        Person p = person("Monthly Open Ahead");
        var holidays = ok(admin, get("/api/holidays"), null).findValuesAsText("date");
        LocalDate start = LocalDate.now(OFFICE).plusDays(1);
        long tplId = ok(admin, post("/api/recurring"), map(
                "title", "Monthly open " + p.id(), "assigneeId", p.id(), "frequency", "MONTHLY",
                "startDate", start.toString(), "scheduledTime", "09:30", "durationMinutes", 20)).get("id").asLong();
        // a later month whose day is a working day, well past the 7 days the server fills
        LocalDate later = start.plusMonths(2);
        for (int i = 0; i < 12 && (later.getDayOfWeek() == DayOfWeek.SUNDAY || holidays.contains(later.toString())
                || later.getDayOfMonth() != start.getDayOfMonth()); i++) {
            later = start.plusMonths(3 + i);
        }

        long taskId = ok(p.token(), post("/api/recurring/" + tplId + "/copies?date=" + later), null).get("taskId").asLong();
        JsonNode task = ok(p.token(), get("/api/tasks/" + taskId), null);
        assertThat(task.get("repeat").asText()).isEqualTo("MONTHLY");
        assertThat(java.time.Instant.parse(task.get("scheduledAt").asText()).atZone(OFFICE).toLocalDate()).isEqualTo(later);
        // opening it again gives the same task, not a second copy
        assertThat(ok(p.token(), post("/api/recurring/" + tplId + "/copies?date=" + later), null).get("taskId").asLong()).isEqualTo(taskId);
        // a day it does not repeat on
        call(p.token(), post("/api/recurring/" + tplId + "/copies?date=" + later.plusDays(1)), null).andExpect(status().isBadRequest());
    }

    @Test
    void monthlyTaskCanBeDueOnALaterDayInsteadOfAfterMinutes() throws Exception {
        Person p = person("Monthly Due Later");
        var holidays = ok(admin, get("/api/holidays"), null).findValuesAsText("date");
        LocalDate occurrence = LocalDate.now(OFFICE).plusDays(1);
        for (int i = 0; i < 7 && (occurrence.getDayOfWeek() == DayOfWeek.SUNDAY || holidays.contains(occurrence.toString())); i++) {
            occurrence = occurrence.plusDays(1);
        }

        JsonNode template = ok(admin, post("/api/recurring"), map(
                "title", "Monthly bills " + p.id(), "assigneeId", p.id(), "frequency", "MONTHLY",
                "startDate", occurrence.toString(), "scheduledTime", "09:30",
                "dueTime", "17:00", "dueDaysAfter", 3));
        assertThat(template.get("durationMinutes").isNull()).isTrue();
        assertThat(template.get("dueDaysAfter").asInt()).isEqualTo(3);
        assertThat(template.get("dueTime").asText()).isEqualTo("17:00:00");

        JsonNode task = null;
        for (JsonNode t : ok(admin, get("/api/tasks?assigneeId=" + p.id()), null)) {
            if (t.get("recurringTemplateId").asLong() == template.get("id").asLong()) task = t;
        }
        assertThat(task).isNotNull();
        var start = java.time.Instant.parse(task.get("scheduledAt").asText()).atZone(OFFICE);
        var due = java.time.Instant.parse(task.get("dueAt").asText()).atZone(OFFICE);
        assertThat(start.toLocalDate()).isEqualTo(occurrence);
        assertThat(start.toLocalTime().toString()).isEqualTo("09:30");
        assertThat(due.toLocalDate()).isEqualTo(occurrence.plusDays(3));
        assertThat(due.toLocalTime().toString()).isEqualTo("17:00");

        // a weekly task must be due before the next week's copy starts
        call(admin, post("/api/recurring"), map("title", "Too late", "assigneeId", p.id(), "frequency", "WEEKLY",
                "dayOfWeek", "MONDAY", "scheduledTime", "09:30", "dueTime", "17:00", "dueDaysAfter", 7))
                .andExpect(status().isBadRequest());
        // same day: due time must be after the start time
        call(admin, post("/api/recurring"), map("title", "Backwards", "assigneeId", p.id(), "frequency", "MONTHLY",
                "startDate", occurrence.toString(), "scheduledTime", "09:30", "dueTime", "09:00", "dueDaysAfter", 0))
                .andExpect(status().isBadRequest());
    }

    @Test
    void employeesCanCreateRepeatingWorkForOthersButCannotChangeAdminAssignments() throws Exception {
        Person p = person("Self Twelve");
        Person other = person("Other Thirteen");
        JsonNode assigned = ok(p.token(), post("/api/recurring"), map("title", "My plan", "frequency", "DAILY", "assigneeId", other.id()));
        assertThat(assigned.at("/assignee/id").asLong()).isEqualTo(other.id());
        assertThat(assigned.get("selfOwned").asBoolean()).isFalse();
        assertThat(assigned.at("/createdBy/id").asLong()).isEqualTo(p.id());
        JsonNode fromAdmin = ok(admin, post("/api/recurring"), map("title", "Admin plan", "frequency", "DAILY", "assigneeId", p.id()));
        call(p.token(), patch("/api/recurring/" + fromAdmin.get("id").asLong() + "/active?value=false"), null)
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.message").value("Only an admin can change a repeating task"));
        // not even one they set up themselves: they can see it, but only an admin changes or stops it
        call(p.token(), patch("/api/recurring/" + assigned.get("id").asLong() + "/active?value=false"), null)
                .andExpect(status().isForbidden());
        call(p.token(), delete("/api/recurring/" + assigned.get("id").asLong()), null).andExpect(status().isForbidden());
        assertThat(ok(p.token(), get("/api/recurring"), null).findValuesAsText("title")).contains("My plan", "Admin plan");
        assertThat(ok(admin, patch("/api/recurring/" + assigned.get("id").asLong() + "/active?value=false"), null)
                .get("active").asBoolean()).isFalse();
        call(other.token(), patch("/api/recurring/" + fromAdmin.get("id").asLong() + "/active?value=false"), null).andExpect(status().isNotFound());
    }

    @Test
    void holidayRemovesCopiesAndDeletingBringsThemBack() throws Exception {
        Person p = person("Holiday Fourteen");
        ok(admin, post("/api/recurring"), map("title", "Site report " + p.id(), "assigneeId", p.id(), "frequency", "DAILY", "dueTime", "19:00"));
        LocalDate day = LocalDate.now(OFFICE).plusDays(1);
        while (day.getDayOfWeek() == DayOfWeek.SUNDAY) day = day.plusDays(1);
        String q = "/api/tasks?assigneeId=" + p.id() + "&workFrom=" + day + "&workTo=" + day;
        assertThat(ok(admin, get(q), null).size()).isEqualTo(1);

        call(p.token(), post("/api/holidays"), map("date", day.toString(), "name", "X")).andExpect(status().isForbidden());
        JsonNode h = ok(admin, post("/api/holidays"), map("date", day.toString(), "name", "Local holiday"));
        assertThat(ok(admin, get(q), null).size()).isZero();
        call(admin, post("/api/holidays"), map("date", day.toString(), "name", "Again")).andExpect(status().isBadRequest());
        ok(admin, delete("/api/holidays/" + h.get("id").asLong()), null);
        assertThat(ok(admin, get(q), null).size()).isEqualTo(1);
    }

    // ================================================================ FMS

    Map<String, Object> flow(String name, String frequency, long step1, long step2) {
        return map("name", name, "description", "Vendor bill received", "frequency", frequency, "startTime", "00:01", "endTime", "23:59",
                "formFields", List.of(map("label", "Vendor", "type", "text", "required", true),
                        map("label", "Site", "type", "select", "options", "PIL, AIGP")),
                "steps", List.of(map("title", "Check bill", "assigneeId", step1, "hours", 1, "checklist", List.of("Match PO", " ", "Match GRN")),
                        map("title", "Approve payment", "assigneeId", step2, "hours", 2), map("title", "  ")));
    }

    @Test
    void workflowSetupIsChecked() throws Exception {
        Person s = person("Step Fifteen");
        Map<String, Object> bad = flow("", "ON_DEMAND", s.id(), s.id());
        call(admin, post("/api/workflows"), bad).andExpect(jsonPath("$.message").value("Give the workflow a name"));
        bad = flow("F", "ON_DEMAND", s.id(), s.id());
        bad.put("endTime", "00:00");
        call(admin, post("/api/workflows"), bad).andExpect(jsonPath("$.message").value("End time must be after start time"));
        bad = flow("F", "WEEKLY", s.id(), s.id());
        call(admin, post("/api/workflows"), bad).andExpect(jsonPath("$.message").value("Choose a day of the week for weekly workflows"));
        bad = flow("F", "ON_DEMAND", s.id(), s.id());
        bad.put("department", "A".repeat(81));
        call(admin, post("/api/workflows"), bad).andExpect(jsonPath("$.message").value("Department must be 80 characters or fewer"));
        Map<String, Object> request = flow("Bill approval", "ON_DEMAND", s.id(), s.id());
        request.put("department", " Accounts ");
        JsonNode w = ok(admin, post("/api/workflows"), request);
        assertThat(w.get("department").asText()).isEqualTo("Accounts");
        request.put("department", "Projects");
        JsonNode updated = ok(admin, put("/api/workflows/" + w.get("id").asLong()), request);
        assertThat(updated.get("department").asText()).isEqualTo("Projects");
        assertThat(w.get("steps").size()).isEqualTo(2);   // blank step skipped
        assertThat(w.at("/steps/0/checklist").size()).isEqualTo(2);   // blank how step skipped
        assertThat(w.at("/formFields/1/options").toString()).isEqualTo("[\"PIL\",\"AIGP\"]");
        assertThat(w.at("/formFields/0/id").asText()).isEqualTo("f1");
        assertThat(w.get("totalHours").asInt()).isEqualTo(3);
        assertThat(w.get("startTime").asText()).isEqualTo("00:01");
    }

    @Test
    void workflowCanBeCreatedWithoutAssigningAnySteps() throws Exception {
        Person s1 = person("Unassigned FMS One");
        Map<String, Object> request = flow("Unassigned FMS " + UUID.randomUUID(), "ON_DEMAND", s1.id(), s1.id());
        List<Map<String, Object>> steps = List.of(
                map("title", "Check bill", "assigneeId", null, "hours", 1, "checklist", List.of("Match PO", "Match GRN")),
                map("title", "Approve payment", "assigneeId", null, "hours", 2));
        request.put("steps", steps);
        JsonNode workflow = ok(admin, post("/api/workflows"), request);
        assertThat(workflow.at("/steps/0/assignee").isNull()).isTrue();
        assertThat(workflow.at("/steps/1/assignee").isNull()).isTrue();
        call(admin, post("/api/workflows/" + workflow.get("id").asLong() + "/start-now"), map("formData", Map.of()))
                .andExpect(jsonPath("$.message").value("Assign an active person to every FMS step before starting it"));

        request.put("steps", List.of(
                map("title", "Check bill", "assigneeId", s1.id(), "hours", 1, "checklist", List.of("Match PO", "Match GRN")),
                map("title", "Approve payment", "assigneeId", s1.id(), "hours", 2)));
        JsonNode assigned = ok(admin, put("/api/workflows/" + workflow.get("id").asLong()), request);
        assertThat(assigned.at("/steps/0/assignee/id").asLong()).isEqualTo(s1.id());
    }

    @Test
    void startNowChecklistNextStepAndFinish() throws Exception {
        Person s1 = person("Checker Sixteen");
        Person s2 = person("Approver Seventeen");
        JsonNode w = ok(admin, post("/api/workflows"), flow("Bill flow " + UUID.randomUUID(), "ON_DEMAND", s1.id(), s2.id()));
        String start = "/api/workflows/" + w.get("id").asLong() + "/start-now";
        call(admin, post(start), map("formData", Map.of())).andExpect(jsonPath("$.message").value("Please fill “Vendor”"));
        call(admin, post(start), map("formData", map("f1", "A", "f2", "Other"))).andExpect(jsonPath("$.message").value("Choose a valid option for “Site”"));
        JsonNode run = ok(admin, post(start), map("formData", map("f1", " Asian Paints ", "f2", "PIL")));
        assertThat(run.get("label").asText()).isEqualTo("Asian Paints");
        assertThat(run.at("/steps/0/task/status").asText()).isEqualTo("IN_PROGRESS");
        assertThat(run.at("/steps/1/task").isNull()).isTrue();

        long step1 = run.at("/steps/0/task/id").asLong();
        JsonNode t1 = ok(s1.token(), get("/api/tasks/" + step1), null);
        assertThat(t1.at("/workflow/step").asInt()).isEqualTo(1);
        assertThat(t1.get("estimatedHours").asInt()).isEqualTo(1);
        assertThat(t1.get("dueAt").isNull()).isFalse();
        assertThat(t1.get("reviewer").isNull()).isTrue();
        call(s1.token(), post("/api/tasks/" + step1 + "/status"), map("status", "COMPLETED"))
                .andExpect(jsonPath("$.message").value("Tick every checklist item first, then mark the step done"));
        ok(s1.token(), post("/api/tasks/" + step1 + "/checklist"), map("index", 0, "done", true));
        ok(s1.token(), post("/api/tasks/" + step1 + "/checklist"), map("index", 1, "done", true));
        call(s1.token(), post("/api/tasks/" + step1 + "/checklist"), map("index", 5, "done", true)).andExpect(status().isNotFound());
        ok(s1.token(), post("/api/tasks/" + step1 + "/status"), map("status", "COMPLETED"));
        call(s1.token(), get("/api/tasks/" + step1), null).andExpect(status().isNotFound());

        JsonNode live = ok(s2.token(), get("/api/workflows/runs/" + run.get("id").asLong()), null);
        assertThat(live.get("currentStep").asInt()).isEqualTo(2);
        assertThat(live.at("/steps/1/task/id").asLong()).isEqualTo(step1);
        assertThat(live.at("/steps/0/task/id").isNull()).isTrue();
        assertThat(lastNote(s2.token()).get("message").asText()).contains("Checker Sixteen finished step 1");
        ok(s2.token(), post("/api/tasks/" + live.at("/steps/1/task/id").asLong() + "/status"), map("status", "COMPLETED"));
        JsonNode finished = ok(admin, get("/api/workflows/runs/" + run.get("id").asLong()), null);
        assertThat(finished.get("status").asText()).isEqualTo("DONE");
        finished.get("steps").forEach(st -> assertThat(st.get("delayMinutes").isNull()).isFalse());
        assertThat(ok(admin, get("/api/workflows/" + w.get("id").asLong() + "/runs"), null).size()).isEqualTo(1);
    }

    @Test
    void scheduledRunWaitsForStepOnesForm() throws Exception {
        if (LocalDate.now(OFFICE).getDayOfWeek() == DayOfWeek.SUNDAY) return;   // nothing runs on Sundays
        Person s1 = person("Gate Eighteen");
        Person s2 = person("Sign Nineteen");
        JsonNode w = ok(admin, post("/api/workflows"), flow("Gate pass " + s1.id(), "DAILY", s1.id(), s2.id()));
        JsonNode today = null;
        for (JsonNode r : ok(s1.token(), get("/api/workflows/runs"), null)) {
            if (r.get("workflowId").asLong() == w.get("id").asLong()) today = r;
        }
        assertThat(today).isNotNull();
        assertThat(today.get("needsForm").asBoolean()).isTrue();
        long step1 = today.at("/steps/0/task/id").asLong();
        call(s1.token(), post("/api/tasks/" + step1 + "/status"), map("status", "IN_PROGRESS"))
                .andExpect(jsonPath("$.message").value("Fill the workflow form first. The work starts after the form is filled."));
        String form = "/api/workflows/runs/" + today.get("id").asLong() + "/form";
        call(s2.token(), post(form), map("formData", map("f1", "X"))).andExpect(status().isForbidden());
        JsonNode filled = ok(s1.token(), post(form), map("formData", map("f1", "MH12 AB 1234")));
        assertThat(filled.get("needsForm").asBoolean()).isFalse();
        assertThat(ok(s1.token(), get("/api/tasks/" + step1), null).get("status").asText()).isEqualTo("IN_PROGRESS");
        call(s1.token(), post(form), map("formData", map("f1", "Y"))).andExpect(jsonPath("$.message").value("The form for this run is already filled"));
        assertThat(scheduler.runAll().workflowRuns()).isZero();   // only one scheduled run a day
    }

    @Test
    void linkedTaskHearsWhenItsFmsFinishes() throws Exception {
        Person p = person("Linked Twenty");
        long taskId = ok(p.token(), post("/api/tasks"), map("title", "Site bill")).get("id").asLong();
        Map<String, Object> body = map("name", "Site bill FMS", "frequency", "ON_DEMAND", "startTime", "09:00", "endTime", "18:00",
                "sourceTaskId", taskId, "startNow", true,
                "steps", List.of(map("title", "A", "assigneeId", p.id(), "hours", 1), map("title", "B", "assigneeId", p.id(), "hours", 1)));
        JsonNode w = ok(p.token(), post("/api/workflows"), body);
        assertThat(ok(p.token(), get("/api/workflows?taskId=" + taskId), null).findValuesAsText("name")).containsExactly("Site bill FMS");
        JsonNode run = ok(p.token(), get("/api/workflows/runs?taskId=" + taskId), null).get(0);
        ok(p.token(), post("/api/tasks/" + run.at("/steps/0/task/id").asLong() + "/status"), map("status", "COMPLETED"));
        run = ok(p.token(), get("/api/workflows/runs/" + run.get("id").asLong()), null);
        ok(p.token(), post("/api/tasks/" + run.at("/steps/1/task/id").asLong() + "/status"), map("status", "COMPLETED"));
        assertThat(ok(p.token(), get("/api/workflows/runs?taskId=" + taskId), null).at("/0/status").asText()).isEqualTo("DONE");
        JsonNode history = ok(p.token(), get("/api/tasks/" + taskId + "/activity"), null);
        assertThat(history.get(history.size() - 1).get("comment").asText()).endsWith("finished: all 2 steps completed.");

        Person outsider = person("Outsider TwentyOne");
        call(outsider.token(), post("/api/tasks"), map("title", "X", "workflowId", w.get("id").asLong()))
                .andExpect(jsonPath("$.message").value("Choose an FMS you can access"));
        call(outsider.token(), patch("/api/workflows/" + w.get("id").asLong() + "/active?value=false"), null).andExpect(status().isNotFound());
    }

    @Test
    void anyVisibleEmployeeCanEditFmsButCannotPauseIt() throws Exception {
        Person stepOne = person("Fms Editor");
        Person stepTwo = person("Fms Reviewer");
        Map<String, Object> initial = flow("Editable FMS " + UUID.randomUUID(), "ON_DEMAND", stepOne.id(), stepTwo.id());
        initial.put("startTime", "10:00");
        initial.put("endTime", "18:00");
        JsonNode workflow = ok(admin, post("/api/workflows"), initial);
        String path = "/api/workflows/" + workflow.get("id").asLong();

        Map<String, Object> edit = flow("Updated FMS " + UUID.randomUUID(), "ON_DEMAND", stepOne.id(), stepTwo.id());
        edit.put("startTime", "10:00");
        edit.put("endTime", "18:00");
        JsonNode updated = ok(stepOne.token(), put(path), edit);
        assertThat(updated.get("name").asText()).startsWith("Updated FMS");
        call(stepOne.token(), patch(path + "/active?value=false"), null).andExpect(status().isForbidden());

        Person outsider = person("Fms Outsider");
        Map<String, Object> unauthorized = flow("Unauthorized edit", "ON_DEMAND", stepOne.id(), stepTwo.id());
        unauthorized.put("startTime", "10:00");
        unauthorized.put("endTime", "18:00");
        call(outsider.token(), put(path), unauthorized)
                .andExpect(status().isNotFound());
    }

    @Test
    void startingDailyFmsForLinkedTaskCreatesOnlyOneRunToday() throws Exception {
        Person stepOne = person("Daily FMS Starter");
        Person stepTwo = person("Daily FMS Next");
        long sourceTaskId = ok(admin, post("/api/tasks"), map("title", "Purchase request " + stepOne.id(),
                "assigneeId", stepOne.id())).get("id").asLong();
        Map<String, Object> request = flow("Linked daily FMS " + UUID.randomUUID(), "DAILY", stepOne.id(), stepTwo.id());
        request.put("startTime", "10:00");
        request.put("endTime", "18:00");
        request.put("sourceTaskId", sourceTaskId);
        request.put("startNow", true);

        JsonNode workflow = ok(admin, post("/api/workflows"), request);
        scheduler.runAll();
        JsonNode runs = ok(admin, get("/api/workflows/" + workflow.get("id").asLong() + "/runs"), null);
        assertThat(runs).hasSize(1);
        assertThat(runs.get(0).at("/sourceTask/id").asLong()).isEqualTo(sourceTaskId);
        JsonNode secondRun = ok(admin, post("/api/workflows/" + workflow.get("id").asLong() + "/start-now"),
                map("formData", map("f1", "PIL", "f2", "AIGP")));
        assertThat(secondRun.get("id").asLong()).isNotEqualTo(runs.get(0).get("id").asLong());
        assertThat(ok(admin, get("/api/workflows/" + workflow.get("id").asLong() + "/runs"), null)).hasSize(2);
    }

    // ================================================================ reports & notifications

    @Test
    void reportsAddUpAndEmployeesSeeOnlyThemselves() throws Exception {
        Person p = person("Report TwentyTwo");
        JsonNode d = ok(admin, get("/api/reports/dashboard"), null);
        assertThat(d.get("totalOpen").asLong()).isEqualTo(d.get("todo").asLong() + d.get("inProgress").asLong() + d.get("awaitingReview").asLong());
        long byPriority = 0;
        for (JsonNode v : d.get("openByPriority")) byPriority += v.asLong();
        assertThat(byPriority).isEqualTo(d.get("totalOpen").asLong());

        JsonNode team = ok(admin, get("/api/reports/team"), null);
        team.forEach(m -> assertThat(m.at("/today/total").asLong())
                .isEqualTo(m.at("/today/todo").asLong() + m.at("/today/inProgress").asLong() + m.at("/today/done").asLong()));
        call(p.token(), get("/api/reports/team"), null).andExpect(status().isForbidden());

        JsonNode perf = ok(p.token(), get("/api/reports/performance?employeeId=1"), null);
        assertThat(perf.get("employeeId").asLong()).isEqualTo(p.id());
        assertThat(perf.get("trend").size()).isEqualTo(6);
        assertThat(perf.has("score")).isTrue();   // performance fields are at the top level
        assertThat(ok(admin, get("/api/reports/yearly?employeeId=" + p.id() + "&year=2026"), null).get("months").size()).isEqualTo(12);
        call(admin, get("/api/reports/performance?month=2026-13"), null).andExpect(jsonPath("$.message").value("Invalid month: 2026-13"));

        JsonNode daily = ok(admin, get("/api/reports/daily?from=2026-10-01&to=2026-10-07"), null);
        assertThat(daily.size()).isEqualTo(7);
        assertThat(daily.at("/0/date").asText()).isEqualTo("2026-10-01");
        call(admin, get("/api/reports/daily?from=2026-10-07&to=2026-10-01"), null)
                .andExpect(jsonPath("$.message").value("'to' date must be on or after 'from' date"));
    }

    @Test
    void dailySummaryOnceAndReadState() throws Exception {
        Person p = person("Notes TwentyThree");
        ok(p.token(), get("/api/notifications/unread-count"), null);
        ok(p.token(), get("/api/notifications"), null);
        long summaries = 0;
        for (JsonNode n : ok(p.token(), get("/api/notifications"), null)) if ("DAILY_DIGEST".equals(n.get("type").asText())) summaries++;
        assertThat(summaries).isEqualTo(1);
        long first = ok(p.token(), get("/api/notifications?limit=1"), null).at("/0/id").asLong();
        Person other = person("Other TwentyFour");
        call(other.token(), post("/api/notifications/" + first + "/read"), null).andExpect(status().isNotFound());
        ok(p.token(), post("/api/notifications/read-all"), null);
        assertThat(ok(p.token(), get("/api/notifications/unread-count"), null).get("count").asLong()).isZero();
    }

    @Test
    void dayBeforeAndDueDayRemindersHighAlwaysOthersOnlyWhileInToDo() throws Exception {
        Person p = person("Day Reminder TwentySix");
        java.time.LocalDate today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Kolkata"));
        String tomorrow = today.plusDays(1) + "T23:00";
        String later = today.plusDays(3) + "T18:00";
        long high = ok(admin, post("/api/tasks"), map("title", "Urgent site visit " + p.id(), "assigneeId", p.id(),
                "priority", "HIGH", "dueAt", tomorrow)).get("id").asLong();
        ok(admin, post("/api/tasks"), map("title", "Plain todo " + p.id(), "assigneeId", p.id(), "priority", "LOW", "dueAt", tomorrow));
        // own work added already started: never in To do, so no day reminder
        ok(p.token(), post("/api/tasks"), map("title", "Plain started " + p.id(), "priority", "MEDIUM", "status", "IN_PROGRESS", "dueAt", tomorrow));
        ok(admin, post("/api/tasks"), map("title", "Far away " + p.id(), "assigneeId", p.id(), "priority", "HIGH", "dueAt", later));
        ok(p.token(), post("/api/tasks/" + high + "/status"), map("status", "IN_PROGRESS"));

        scheduler.sendReminders();
        scheduler.sendReminders();   // once a day only
        java.util.List<String> msgs = new java.util.ArrayList<>();
        for (JsonNode n : ok(p.token(), get("/api/notifications"), null)) msgs.add(n.get("message").asText());
        java.util.function.Predicate<String> dayNote = m -> m.startsWith("Due tomorrow: ") || m.startsWith("Due today: ");
        // high priority: reminded even though it is started
        assertThat(msgs.stream().filter(m -> dayNote.test(m) && m.contains("Urgent site visit")).toList()).hasSize(1)
                .allMatch(m -> m.contains("High priority"));
        // other priorities: only while still in To do
        assertThat(msgs.stream().filter(m -> dayNote.test(m) && m.contains("Plain todo")).toList()).hasSize(1)
                .allMatch(m -> m.endsWith("is not started yet"));
        assertThat(msgs.stream().filter(m -> dayNote.test(m) && m.contains("Plain started")).toList()).isEmpty();
        // not yet: due in 3 days
        assertThat(msgs.stream().filter(m -> m.contains("Far away") && dayNote.test(m)).toList()).isEmpty();
    }

    @Test
    void overdueReminderOncePerTask() throws Exception {
        Person p = person("Late TwentyFive");
        String pastDue = java.time.Instant.now().minusSeconds(3600).toString();
        ok(admin, post("/api/tasks"), map("title", "Late labour sheet " + p.id(), "assigneeId", p.id(), "dueAt", pastDue));
        assertThat(scheduler.sendReminders()).isGreaterThanOrEqualTo(1);
        assertThat(lastNote(p.token()).get("message").asText()).startsWith("Overdue: \"Late labour sheet");
        int again = scheduler.sendReminders();
        assertThat(lastNote(p.token()).get("message").asText()).startsWith("Overdue: \"Late labour sheet");
        assertThat(again).isGreaterThanOrEqualTo(0);
        long overdueNotes = 0;
        for (JsonNode n : ok(p.token(), get("/api/notifications"), null)) if ("OVERDUE".equals(n.get("type").asText())) overdueNotes++;
        assertThat(overdueNotes).isEqualTo(1);
    }

    @Test
    void instrumentsAreGivenShiftedSubmittedAndKeepTheirHistory() throws Exception {
        // the tab starts with the default instruments: some at sites with a person, the rest free in the office store
        JsonNode defaults = ok(admin, get("/api/instruments"), null);
        assertThat(defaults.findValuesAsText("name")).contains("Moisture meter", "PU injection pump", "Coating thickness gauge (DFT)");
        long pumpId = 0;
        int atSites = 0;
        for (JsonNode d : defaults) {
            String name = d.get("name").asText();
            if ("IN_USE".equals(d.get("status").asText())) {
                atSites++;
                assertThat(d.get("holder").isNull()).isFalse();
            }
            if ("Aluminium ladder (8 ft)".equals(name)) {
                assertThat(d.get("status").asText()).isEqualTo("FREE");
                assertThat(d.get("location").asText()).isEqualTo("Office store");
            }
            if ("PU injection pump".equals(name)) {
                pumpId = d.get("id").asLong();
                assertThat(d.get("status").asText()).isEqualTo("IN_USE");
                assertThat(d.get("location").asText()).isEqualTo("Wakad");
                assertThat(d.get("project").asText()).isEqualTo("Villa 12 terrace waterproofing");
            }
        }
        assertThat(atSites).isEqualTo(6);
        // a default instrument at a site can be submitted back to the office store
        JsonNode pump = ok(admin, post("/api/instruments/" + pumpId + "/submit"), map("note", "back from Wakad"));
        assertThat(pump.get("status").asText()).isEqualTo("FREE");
        assertThat(pump.get("location").asText()).isEqualTo("Office store");

        Person site = person("Instrument Site Engineer");
        Person other = person("Instrument Other Engineer");

        // anyone can add one; given straight to a person
        JsonNode meter = ok(site.token(), post("/api/instruments"), map("name", "Moisture meter", "make", "Protimeter",
                "info", "Pin + pinless", "holderId", site.id(), "location", "Kharadi", "project", "AIGP"));
        long id = meter.get("id").asLong();
        assertThat(meter.get("status").asText()).isEqualTo("IN_USE");
        assertThat(meter.at("/holder/id").asLong()).isEqualTo(site.id());
        assertThat(meter.get("location").asText()).isEqualTo("Kharadi");
        assertThat(meter.get("historyCount").asInt()).isEqualTo(1);
        assertThat(meter.get("make").asText()).isEqualTo("Protimeter");
        // its details (name, make, info) can be edited; who has it does not change
        JsonNode edited = ok(site.token(), put("/api/instruments/" + id), map("name", "Moisture meter", "make", " Tramex ",
                "info", "Pin + pinless"));
        assertThat(edited.get("make").asText()).isEqualTo("Tramex");
        assertThat(edited.at("/holder/id").asLong()).isEqualTo(site.id());
        call(site.token(), post("/api/instruments"), map("name", "Laser", "holderId", site.id()))
                .andExpect(status().isBadRequest());   // a person needs a site location

        // shift to another person: they become the holder
        JsonNode shifted = ok(site.token(), post("/api/instruments/" + id + "/give"),
                map("holderId", other.id(), "location", "Pirangut", "project", "Coca-Cola", "note", "for slab test"));
        assertThat(shifted.at("/holder/id").asLong()).isEqualTo(other.id());
        assertThat(shifted.get("project").asText()).isEqualTo("Coca-Cola");
        call(other.token(), post("/api/instruments/" + id + "/give"),
                map("holderId", other.id(), "location", "Pirangut", "project", "Coca-Cola")).andExpect(status().isBadRequest());

        // submit: free in the office store; submitting again is refused
        JsonNode free = ok(other.token(), post("/api/instruments/" + id + "/submit"), map("note", "working fine"));
        assertThat(free.get("status").asText()).isEqualTo("FREE");
        assertThat(free.get("holder").isNull()).isTrue();
        assertThat(free.get("location").asText()).isEqualTo("Office store");
        call(other.token(), post("/api/instruments/" + id + "/submit"), map()).andExpect(status().isBadRequest());

        // history: who had it, from when to when, and how it ended
        JsonNode history = ok(admin, get("/api/instruments/" + id + "/history"), null);
        assertThat(history).hasSize(2);
        assertThat(history.get(0).at("/holder/id").asLong()).isEqualTo(site.id());
        assertThat(history.get(0).get("endAction").asText()).isEqualTo("SHIFTED");
        assertThat(history.get(1).at("/holder/id").asLong()).isEqualTo(other.id());
        assertThat(history.get(1).get("endAction").asText()).isEqualTo("SUBMITTED");
        assertThat(history.get(1).get("endNote").asText()).isEqualTo("working fine");
        assertThat(history.get(1).get("endedAt").isNull()).isFalse();

        // everyone sees the same list, with Sr No
        JsonNode list = ok(other.token(), get("/api/instruments"), null);
        JsonNode row = null;
        for (JsonNode r : list) if (r.get("id").asLong() == id) row = r;
        assertThat(row).isNotNull();
        assertThat(row.get("srNo").asLong()).isPositive();
        assertThat(row.get("historyCount").asInt()).isEqualTo(2);
    }

    @Test
    void instrumentsGoForRepairComeBackAndCanBeRemovedWithAReason() throws Exception {
        Person site = person("Repair Site Engineer");
        Person next = person("Repair Next Engineer");
        JsonNode drill = ok(site.token(), post("/api/instruments"), map("name", "Core cutter", "holderId", site.id(),
                "location", "Wakad", "project", "Villa 12"));
        long id = drill.get("id").asLong();

        // repair form needs the problem and the shop
        call(site.token(), post("/api/instruments/" + id + "/repair"), map("repairShop", "Bosch service"))
                .andExpect(status().isBadRequest());
        JsonNode inRepair = ok(site.token(), post("/api/instruments/" + id + "/repair"), map("problem", "Motor sparking",
                "repairShop", "Bosch service, Pimpri", "expectedBack", "2030-01-10", "estimatedCost", 1500, "note", "bill needed"));
        assertThat(inRepair.get("status").asText()).isEqualTo("REPAIR");
        assertThat(inRepair.get("holder").isNull()).isTrue();
        assertThat(inRepair.get("location").asText()).isEqualTo("Bosch service, Pimpri");
        assertThat(inRepair.at("/repair/problem").asText()).isEqualTo("Motor sparking");
        assertThat(inRepair.at("/repair/expectedBack").asText()).isEqualTo("2030-01-10");
        assertThat(inRepair.get("repairCount").asInt()).isEqualTo(1);
        // the site use ended because of the repair
        JsonNode uses = ok(admin, get("/api/instruments/" + id + "/history"), null);
        assertThat(uses.get(0).get("endAction").asText()).isEqualTo("REPAIR");

        // under repair: cannot be given, submitted or sent again
        call(next.token(), post("/api/instruments/" + id + "/give"), map("holderId", next.id(), "location", "Baner"))
                .andExpect(status().isBadRequest());
        call(next.token(), post("/api/instruments/" + id + "/submit"), map()).andExpect(status().isBadRequest());
        call(next.token(), post("/api/instruments/" + id + "/repair"), map("problem", "x", "repairShop", "y"))
                .andExpect(status().isBadRequest());

        // back from repair: free in the office store, the repair keeps its cost and note
        JsonNode back = ok(next.token(), post("/api/instruments/" + id + "/repair/done"), map("repairCost", 1200, "note", "brushes changed"));
        assertThat(back.get("status").asText()).isEqualTo("FREE");
        assertThat(back.get("location").asText()).isEqualTo("Office store");
        call(next.token(), post("/api/instruments/" + id + "/repair/done"), map()).andExpect(status().isBadRequest());
        JsonNode repairs = ok(admin, get("/api/instruments/" + id + "/repairs"), null);
        assertThat(repairs).hasSize(1);
        assertThat(repairs.get(0).get("repairCost").decimalValue()).isEqualByComparingTo("1200");
        assertThat(repairs.get(0).get("returnNote").asText()).isEqualTo("brushes changed");
        assertThat(repairs.get(0).at("/returnedBy/id").asLong()).isEqualTo(next.id());

        // remove: needs a reason; it leaves the list, keeps who removed it and why
        ok(next.token(), post("/api/instruments/" + id + "/give"), map("holderId", next.id(), "location", "Baner"));
        call(next.token(), post("/api/instruments/" + id + "/remove"), map("reason", " ")).andExpect(status().isBadRequest());
        JsonNode removed = ok(next.token(), post("/api/instruments/" + id + "/remove"), map("reason", "Damaged beyond repair"));
        assertThat(removed.get("status").asText()).isEqualTo("REMOVED");
        assertThat(removed.at("/removedBy/id").asLong()).isEqualTo(next.id());
        assertThat(removed.get("removedReason").asText()).isEqualTo("Damaged beyond repair");
        assertThat(ok(admin, get("/api/instruments"), null).findValuesAsText("name")).doesNotContain("Core cutter");
        assertThat(ok(admin, get("/api/instruments?removed=true"), null).findValuesAsText("name")).contains("Core cutter");
        uses = ok(admin, get("/api/instruments/" + id + "/history"), null);
        assertThat(uses.get(uses.size() - 1).get("endAction").asText()).isEqualTo("REMOVED");
        // nothing more can be done with a removed one
        call(next.token(), post("/api/instruments/" + id + "/give"), map("holderId", next.id(), "location", "Baner"))
                .andExpect(status().isBadRequest());
        call(next.token(), post("/api/instruments/" + id + "/remove"), map("reason", "again")).andExpect(status().isBadRequest());

        // the list's Sr No still counts 1, 2, 3 ... without gaps
        JsonNode list = ok(admin, get("/api/instruments"), null);
        for (int i = 0; i < list.size(); i++) assertThat(list.get(i).get("srNo").asLong()).isEqualTo(i + 1);
    }

    @Test
    void eachUnitHasItsOwnMaterialCodeAndSeveralUnitsCountUp() throws Exception {
        Person site = person("Units Site Engineer");
        // the default instruments have their own codes
        JsonNode defaults = ok(admin, get("/api/instruments"), null);
        for (JsonNode d : defaults) {
            if ("Hammer drill machine".equals(d.get("name").asText())) assertThat(d.get("materialCode").asText()).isEqualTo("INS-010");
        }

        // several units go to the office store; giving them to a person is one by one
        call(site.token(), post("/api/instruments"), map("name", "Rotary hammer", "materialCode", "rh-26", "quantity", 3,
                "holderId", site.id(), "location", "Wakad")).andExpect(status().isBadRequest());
        call(site.token(), post("/api/instruments"), map("name", "Rotary hammer", "quantity", 0)).andExpect(status().isBadRequest());
        call(site.token(), post("/api/instruments"), map("name", "Rotary hammer", "quantity", 101)).andExpect(status().isBadRequest());

        // 3 units from RH-08: their codes count up, keeping the zero (RH-08, RH-09, RH-10)
        JsonNode first = ok(site.token(), post("/api/instruments"), map("name", "Rotary hammer", "make", "Bosch",
                "materialCode", " rh-08 ", "info", "SDS plus", "quantity", 3));
        assertThat(first.get("materialCode").asText()).isEqualTo("RH-08");
        List<String> codes = new java.util.ArrayList<>();
        for (JsonNode r : ok(site.token(), get("/api/instruments"), null)) {
            if ("Rotary hammer".equals(r.get("name").asText())) {
                codes.add(r.get("materialCode").asText());
                assertThat(r.get("make").asText()).isEqualTo("Bosch");
                assertThat(r.get("status").asText()).isEqualTo("FREE");
            }
        }
        assertThat(codes).containsExactly("RH-08", "RH-09", "RH-10");

        // a code another unit has is refused, and the message says the next free one
        call(site.token(), post("/api/instruments"), map("name", "Rotary hammer", "materialCode", "RH-09"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("the next free one is RH-11")));
        call(site.token(), post("/api/instruments"), map("name", "Moisture meter", "materialCode", "INS-001"))
                .andExpect(status().isBadRequest());
        // two more starting from a free code skip the used ones: RH-07 is free, then RH-08 … RH-10 are taken → RH-11
        ok(site.token(), post("/api/instruments"), map("name", "Rotary hammer", "materialCode", "RH-07", "quantity", 2));
        codes.clear();
        for (JsonNode r : ok(site.token(), get("/api/instruments"), null)) {
            if ("Rotary hammer".equals(r.get("name").asText())) codes.add(r.get("materialCode").asText());
        }
        assertThat(codes).containsExactly("RH-08", "RH-09", "RH-10", "RH-07", "RH-11");

        // editing: its own code is fine; another unit's code is refused
        long id = first.get("id").asLong();
        ok(site.token(), put("/api/instruments/" + id), map("name", "Rotary hammer", "materialCode", "RH-08"));
        call(site.token(), put("/api/instruments/" + id), map("name", "Rotary hammer", "materialCode", "RH-11"))
                .andExpect(status().isBadRequest());

        // each unit is given, shifted and submitted on its own
        ok(site.token(), post("/api/instruments/" + id + "/give"), map("holderId", site.id(), "location", "Baner"));
        int inUse = 0;
        for (JsonNode r : ok(site.token(), get("/api/instruments"), null)) {
            if ("Rotary hammer".equals(r.get("name").asText()) && "IN_USE".equals(r.get("status").asText())) inUse++;
        }
        assertThat(inUse).isEqualTo(1);
    }

    // ================================================================ policies: share link, join requests, members

    @Test
    void policyShareLinkRequestsBecomeMembersAfterAdminAccepts() throws Exception {
        JsonNode policy = ok(admin, post("/api/policies"), map("policyName", "Group Health " + UUID.randomUUID()));
        long id = policy.get("id").asLong();
        ok(admin, put("/api/policies/" + id + "/criteria"), map("criteria", java.util.List.of(
                map("text", "Permanent employee", "needsDocument", false),
                map("text", "Age proof", "needsDocument", true),
                map("text", " ", "needsDocument", false))));   // empty points are dropped
        String token = ok(admin, post("/api/policies/" + id + "/share-link"), null).get("joinToken").asText();

        // anyone with the link sees the name and checklist only, without signing in
        JsonNode open = read(mvc.perform(get("/api/public/policies/" + token)).andExpect(status().isOk()).andReturn());
        assertThat(open.get("criteria")).hasSize(2);
        assertThat(open.has("sumInsured")).isFalse();

        String pdf = java.util.Base64.getEncoder().encodeToString("%PDF-1.4 test".getBytes());
        String notPdf = java.util.Base64.getEncoder().encodeToString("hello".getBytes());
        java.util.function.Function<Object, ResultActions> send = body -> {
            try {
                return mvc.perform(post("/api/public/policies/" + token).contentType(MediaType.APPLICATION_JSON).content(json(body)));
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        };
        send.apply(map("fullName", "Ravi", "phone", "+91 98765 43210", "confirmed", java.util.List.of(true, false),
                "documents", java.util.List.of())).andExpect(status().isBadRequest());           // every point must be confirmed
        send.apply(map("fullName", "Ravi", "phone", "+91 98765 43210", "confirmed", java.util.List.of(true, true),
                "documents", java.util.List.of())).andExpect(status().isBadRequest());           // the PDF is missing
        send.apply(map("fullName", "Ravi", "phone", "+91 98765 43210", "confirmed", java.util.List.of(true, true),
                "documents", java.util.List.of(map("criterionIndex", 1, "fileName", "age.pdf", "data", notPdf))))
                .andExpect(status().isBadRequest());                                             // only PDFs
        send.apply(map("fullName", "Ravi", "phone", "+91 98765 43210", "confirmed", java.util.List.of(true, true),
                "documents", java.util.List.of(map("criterionIndex", 1, "fileName", "age.pdf", "data", pdf))))
                .andExpect(status().isCreated());

        JsonNode req = ok(admin, get("/api/policies/" + id + "/requests"), null).get(0);
        assertThat(req.get("status").asText()).isEqualTo("PENDING");
        long docId = req.get("documents").get(0).get("id").asLong();
        assertThat(ok(admin, get("/api/policies/" + id + "/requests/" + req.get("id").asLong() + "/documents/" + docId), null)
                .get("data").asText()).isEqualTo(pdf);

        JsonNode member = ok(admin, post("/api/policies/" + id + "/requests/" + req.get("id").asLong() + "/accept"), null);
        assertThat(member.get("fullName").asText()).isEqualTo("Ravi");
        call(admin, post("/api/policies/" + id + "/requests/" + req.get("id").asLong() + "/accept"), null).andExpect(status().isBadRequest());

        // columns: rename Note -> Relation, add Date of birth; Ravi's phone (from the request) is kept under Phone
        assertThat(member.get("fields").get("Phone").asText()).isEqualTo("+91 98765 43210");
        JsonNode cols = ok(admin, put("/api/policies/" + id + "/member-columns"), map("columns", java.util.List.of(
                map("name", "Phone", "was", "Phone"), map("name", "Relation", "was", "Note"), map("name", "Date of birth", "was", null))));
        assertThat(cols.get("memberColumns").toString()).isEqualTo("[\"Phone\",\"Relation\",\"Date of birth\"]");
        call(admin, put("/api/policies/" + id + "/member-columns"), map("columns", java.util.List.of(
                map("name", "Name", "was", null)))).andExpect(status().isBadRequest());
        ok(admin, post("/api/policies/" + id + "/members/import"), map("members", java.util.List.of(
                map("fullName", "Asha", "fields", map("relation", "Spouse", "Date of birth", "12-05-1990")), map("fullName", "Kiran"))));
        call(admin, post("/api/policies/" + id + "/members/import"), map("members", java.util.List.of(
                map("fullName", "X", "fields", map("Blood group", "O+"))))).andExpect(status().isBadRequest());
        JsonNode all = ok(admin, get("/api/policies/" + id + "/members"), null);
        assertThat(all).hasSize(3);
        assertThat(all.get(0).get("fields").get("Relation").asText()).isEqualTo("Spouse");   // Asha, matched case-insensitively
        long asha = all.get(0).get("id").asLong();
        assertThat(ok(admin, put("/api/policies/" + id + "/members/" + asha), map("fullName", "Asha Rao",
                "fields", map("Relation", "Wife"))).get("fields").get("Relation").asText()).isEqualTo("Wife");

        // turning the link off closes it; employees cannot see policy requests
        ok(admin, delete("/api/policies/" + id + "/share-link"), null);
        mvc.perform(get("/api/public/policies/" + token)).andExpect(status().isNotFound());
        call(person("Policy Peeker").token(), get("/api/policies/" + id + "/requests"), null).andExpect(status().isForbidden());
    }

    @Test
    void policyClaimGuideKeepsStepsDocumentsAndSeveralPdfs() throws Exception {
        long id = ok(admin, post("/api/policies"), map("policyName", "Fire " + UUID.randomUUID())).get("id").asLong();
        JsonNode p = ok(admin, put("/api/policies/" + id + "/claim-guide"), map(
                "steps", java.util.List.of("Inform the insurer", " ", "Send the claim form"),
                "documents", java.util.List.of("Claim form", "FIR copy")));
        assertThat(p.get("claimSteps")).hasSize(2);
        assertThat(p.get("claimDocuments").get(1).asText()).isEqualTo("FIR copy");
        assertThat(p.get("claimFiles")).isEmpty();

        String form = java.util.Base64.getEncoder().encodeToString("%PDF-1.7 claim form".getBytes());
        String guide = java.util.Base64.getEncoder().encodeToString("%PDF-1.7 insurer guide".getBytes());
        call(admin, post("/api/policies/" + id + "/claim-guide/files"), map("fileName", "claim.docx",
                "data", java.util.Base64.getEncoder().encodeToString("PK..".getBytes()))).andExpect(status().isBadRequest());
        ok(admin, post("/api/policies/" + id + "/claim-guide/files"), map("fileName", "claim-form.pdf", "data", form));
        JsonNode files = ok(admin, post("/api/policies/" + id + "/claim-guide/files"), map("fileName", "guide.pdf", "data", guide)).get("claimFiles");
        assertThat(files).hasSize(2);
        assertThat(files.get(1).get("fileName").asText()).isEqualTo("guide.pdf");
        long formId = files.get(0).get("id").asLong();
        assertThat(ok(admin, get("/api/policies/" + id + "/claim-guide/files/" + formId), null).get("data").asText()).isEqualTo(form);

        JsonNode left = ok(admin, delete("/api/policies/" + id + "/claim-guide/files/" + formId), null).get("claimFiles");
        assertThat(left).hasSize(1);
        call(admin, get("/api/policies/" + id + "/claim-guide/files/" + formId), null).andExpect(status().isNotFound());

        // insurer scans can be big: 16 MB is fine (more than Jackson's default text limit), over 20 MB is refused
        byte[] big = new byte[16 * 1024 * 1024];   // 22 million Base64 characters
        System.arraycopy("%PDF-1.7".getBytes(), 0, big, 0, 8);
        JsonNode bigFiles = ok(admin, post("/api/policies/" + id + "/claim-guide/files"),
                map("fileName", "scan.pdf", "data", java.util.Base64.getEncoder().encodeToString(big))).get("claimFiles");
        assertThat(bigFiles.get(bigFiles.size() - 1).get("sizeBytes").asInt()).isEqualTo(big.length);
        byte[] tooBig = java.util.Arrays.copyOf(big, 21 * 1024 * 1024);
        call(admin, post("/api/policies/" + id + "/claim-guide/files"),
                map("fileName", "huge.pdf", "data", java.util.Base64.getEncoder().encodeToString(tooBig))).andExpect(status().isBadRequest());
    }

    @Test
    void employeesSeeOnlyPoliciesWhereTheirNameAndEmployeeCodeAreMembers() throws Exception {
        String tag = UUID.randomUUID().toString().substring(0, 6);
        String email = "neha." + tag + "@company.com";
        ok(admin, post("/api/employees"), map("fullName", "Neha Joshi", "email", email, "password", "Start@1234",
                "role", "EMPLOYEE", "department", "Purchase", "employeeCode", "EMP-" + tag));
        String neha = login(email, "Start@1234");
        String other = person("Someone Else").token();

        long id = ok(admin, post("/api/policies"), map("policyName", "GMC " + tag, "endDate", LocalDate.now(OFFICE).plusDays(200).toString(),
                "eligibilityNote", "Applicable after 3 months of joining", "benefits", "Cashless at network hospitals\nUp to Rs. 5,00,000",
                "whenToUse", "Hospital admission")).get("id").asLong();
        ok(admin, put("/api/policies/" + id + "/member-columns"), map("columns", java.util.List.of(map("name", "Employee code", "was", null))));
        ok(admin, put("/api/policies/" + id + "/claim-guide"), map("steps", java.util.List.of("Call the TPA"), "documents", java.util.List.of("Claim form")));
        String form = java.util.Base64.getEncoder().encodeToString("%PDF-1.7 claim form".getBytes());
        long formId = ok(admin, post("/api/policies/" + id + "/claim-guide/files"), map("fileName", "claim-form.pdf", "data", form))
                .get("claimFiles").get(0).get("id").asLong();
        long expired = ok(admin, post("/api/policies"), map("policyName", "Old " + tag, "endDate", LocalDate.now(OFFICE).minusDays(1).toString())).get("id").asLong();
        ok(admin, put("/api/policies/" + expired + "/member-columns"), map("columns", java.util.List.of(map("name", "Emp Code", "was", null))));

        // a different name does not count
        ok(admin, post("/api/policies/" + id + "/members"), map("fullName", "Neha Jo", "fields", map("Employee code", "EMP-" + tag)));
        assertThat(ok(neha, get("/api/my-policies"), null)).isEmpty();
        // the name matches (capitals and spaces ignored), whatever the employee code says; an expired policy is not shown
        ok(admin, post("/api/policies/" + id + "/members"), map("fullName", " neha  JOSHI ", "fields", map("Employee code", "EMP-other")));
        ok(admin, post("/api/policies/" + expired + "/members"), map("fullName", "Neha Joshi", "fields", map("Emp Code", "EMP-" + tag)));

        JsonNode mine = ok(neha, get("/api/my-policies"), null);
        assertThat(mine).hasSize(1);
        assertThat(mine.get(0).get("eligibilityNote").asText()).isEqualTo("Applicable after 3 months of joining");
        assertThat(mine.get(0).get("benefits")).hasSize(2);
        assertThat(mine.get(0).has("sumInsured")).isFalse();
        assertThat(ok(neha, get("/api/my-policies/" + id), null).get("claimSteps").get(0).asText()).isEqualTo("Call the TPA");
        // the uploaded claim PDFs are listed and can be opened
        assertThat(ok(neha, get("/api/my-policies/" + id), null).get("claimFiles").get(0).get("fileName").asText()).isEqualTo("claim-form.pdf");
        assertThat(ok(neha, get("/api/my-policies/" + id + "/claim-files/" + formId), null).get("data").asText()).isEqualTo(form);
        call(neha, get("/api/my-policies/" + expired), null).andExpect(status().isNotFound());
        call(neha, get("/api/policies/" + id), null).andExpect(status().isForbidden());   // not the admin pages
        assertThat(ok(other, get("/api/my-policies"), null)).isEmpty();
        call(other, get("/api/my-policies/" + id), null).andExpect(status().isNotFound());
        call(other, get("/api/my-policies/" + id + "/claim-files/" + formId), null).andExpect(status().isNotFound());
    }

    @Test
    void policyEligibilitySentInsideWorkDeskIsAnsweredByTheEmployeeAndAcceptedWithTheirCode() throws Exception {
        String tag = UUID.randomUUID().toString().substring(0, 6);
        String email = "ravi." + tag + "@company.com";
        long raviId = ok(admin, post("/api/employees"), map("fullName", "Ravi Kale", "email", email, "password", "Start@1234",
                "role", "EMPLOYEE", "department", "Purchase", "employeeCode", "EC-" + tag, "phone", "9811122233")).get("id").asLong();
        String ravi = login(email, "Start@1234");

        long id = ok(admin, post("/api/policies"), map("policyName", "GPA " + tag)).get("id").asLong();
        ok(admin, put("/api/policies/" + id + "/criteria"), map("criteria", java.util.List.of(
                map("text", "Permanent employee", "needsDocument", false), map("text", "ID proof", "needsDocument", true))));
        String due = LocalDate.now(OFFICE).plusDays(7).toString();
        call(admin, post("/api/policies/" + id + "/invites"), map("employeeIds", java.util.List.of(raviId),
                "dueDate", LocalDate.now(OFFICE).minusDays(1).toString())).andExpect(status().isBadRequest());   // not in the past
        assertThat(ok(admin, post("/api/policies/" + id + "/invites"), map("employeeIds", java.util.List.of(raviId, raviId), "dueDate", due))).hasSize(1);
        assertThat(ok(admin, post("/api/policies/" + id + "/invites"), map("employeeIds", java.util.List.of(raviId), "dueDate", due))).isEmpty();   // already waiting
        assertThat(lastNote(ravi).get("message").asText()).contains("GPA " + tag).contains("My policies");

        // the employee sees it with the reply-by date and the checklist, and answers it
        JsonNode mine = ok(ravi, get("/api/my-policies/requests"), null).get(0);
        assertThat(mine.get("dueDate").asText()).isEqualTo(due);
        assertThat(mine.get("criteria")).hasSize(2);
        long inviteId = mine.get("id").asLong();
        String pdf = java.util.Base64.getEncoder().encodeToString("%PDF-1.4 id".getBytes());
        call(ravi, post("/api/my-policies/requests/" + inviteId), map("confirmed", java.util.List.of(true, true),
                "documents", java.util.List.of())).andExpect(status().isBadRequest());                   // the PDF is missing
        ok(ravi, post("/api/my-policies/requests/" + inviteId), map("confirmed", java.util.List.of(true, true),
                "documents", java.util.List.of(map("criterionIndex", 1, "fileName", "id.pdf", "data", pdf))));
        call(ravi, post("/api/my-policies/requests/" + inviteId), map("confirmed", java.util.List.of(true, true),
                "documents", java.util.List.of())).andExpect(status().isBadRequest());                   // only once
        call(person("Nosy").token(), post("/api/my-policies/requests/" + inviteId), map("confirmed", java.util.List.of(true, true)))
                .andExpect(status().isNotFound());                                                       // not theirs

        // it waits in the policy's Requests tab; accepting adds them with their employee code -> My policies
        JsonNode req = ok(admin, get("/api/policies/" + id + "/requests"), null).get(0);
        assertThat(req.get("fromEmployee").asText()).isEqualTo("Ravi Kale (EC-" + tag + ")");
        assertThat(req.get("phone").asText()).isEqualTo("9811122233");                                   // from the profile
        assertThat(ok(admin, get("/api/policies/" + id + "/invites"), null).get(0).get("status").asText()).isEqualTo("SUBMITTED");
        JsonNode member = ok(admin, post("/api/policies/" + id + "/requests/" + req.get("id").asLong() + "/accept"), null);
        assertThat(member.get("fields").get("Employee code").asText()).isEqualTo("EC-" + tag);
        assertThat(ok(ravi, get("/api/my-policies"), null).get(0).get("policyName").asText()).isEqualTo("GPA " + tag);
        assertThat(lastNote(ravi).get("message").asText()).contains("You were added");

        // an admin can take back one nobody answered
        long other = ok(admin, post("/api/employees"), map("fullName", "Late Person", "email", "late." + tag + "@company.com",
                "password", "Start@1234", "role", "EMPLOYEE", "department", "Purchase")).get("id").asLong();
        long otherInvite = ok(admin, post("/api/policies/" + id + "/invites"), map("employeeIds", java.util.List.of(other))).get(0).get("id").asLong();
        assertThat(ok(admin, delete("/api/policies/" + id + "/invites/" + otherInvite), null).get("status").asText()).isEqualTo("CANCELLED");
        assertThat(ok(login("late." + tag + "@company.com", "Start@1234"), get("/api/my-policies/requests"), null)).isEmpty();
    }

    // ================================================================ vendor feedback

    ResultActions open(MockHttpServletRequestBuilder b, Object body) throws Exception {
        b.contentType(MediaType.APPLICATION_JSON);
        if (body != null) b.content(json(body));
        return mvc.perform(b);
    }

    // ================================================================ leave requests

    @Test
    void leaveRequestsGoToTheReportingPersonThenTheApproverWhoseApprovalAddsTheLeave() throws Exception {
        Person emp = person("Leave Asker");
        Person approver = person("Leave Approver");
        Person other = person("Leave Bystander");
        Person boss = person("Leave Boss");
        LocalDate today = LocalDate.now(OFFICE);
        // a Monday at least a week ahead, so the week has one Sunday
        LocalDate monday = today.plusDays(7);
        while (monday.getDayOfWeek() != DayOfWeek.MONDAY) monday = monday.plusDays(1);
        LocalDate nextMonday = monday.plusDays(7);

        // only main admins choose the approver; without one nobody can apply
        call(admin, put("/api/leave-requests/settings"), map("approverId", null)).andExpect(status().isOk());
        call(emp.token(), post("/api/leave-requests"), map("startDate", monday.toString(), "endDate", monday.toString(), "reason", "Trip",
                "reportingId", boss.id(), "leaveType", "UNPAID", "handoverId", other.id())).andExpect(status().isBadRequest());
        call(emp.token(), put("/api/leave-requests/settings"), map("approverId", emp.id())).andExpect(status().isForbidden());
        JsonNode s = ok(admin, put("/api/leave-requests/settings"), map("approverId", approver.id()));
        assertThat(s.get("approver").get("id").asLong()).isEqualTo(approver.id());
        assertThat(lastNote(approver.token()).get("message").asText()).contains("made you the leave approver");
        assertThat(ok(approver.token(), get("/api/leave-requests/settings"), null).get("iAmApprover").asBoolean()).isTrue();
        assertThat(ok(emp.token(), get("/api/leave-requests/settings"), null).get("iAmApprover").asBoolean()).isFalse();

        // a holiday inside the leave, and the Sunday, are not counted: Monday..next Monday = 8 days - Sunday - holiday = 6
        LocalDate holiday = monday.plusDays(2);
        long holidayId = ok(admin, post("/api/holidays"), map("date", holiday.toString(), "name", "Leave test holiday", "note", "")).get("id").asLong();
        call(emp.token(), post("/api/leave-requests"), map("startDate", monday.toString(), "endDate", nextMonday.toString(), "reason", " ",
                "reportingId", boss.id(), "leaveType", "UNPAID", "handoverId", other.id())).andExpect(status().isBadRequest());   // reason needed
        call(emp.token(), post("/api/leave-requests"), map("startDate", today.minusDays(1).toString(), "endDate", today.toString(), "reason", "Late",
                "reportingId", boss.id(), "leaveType", "UNPAID", "handoverId", other.id())).andExpect(status().isBadRequest());   // not for past days
        call(emp.token(), post("/api/leave-requests"), map("startDate", monday.toString(), "endDate", nextMonday.toString(), "reason", "Trip"))
                .andExpect(status().isBadRequest());   // the reporting person is needed
        call(emp.token(), post("/api/leave-requests"), map("startDate", monday.toString(), "endDate", nextMonday.toString(), "reason", "Trip",
                "reportingId", emp.id(), "leaveType", "UNPAID", "handoverId", other.id())).andExpect(status().isBadRequest());   // not yourself
        JsonNode r = ok(emp.token(), post("/api/leave-requests"), map("startDate", monday.toString(), "endDate", nextMonday.toString(),
                "reason", "Sister's wedding", "reportingId", boss.id(), "leaveType", "UNPAID", "handoverId", other.id()));
        long id = r.get("id").asLong();
        assertThat(r.get("status").asText()).isEqualTo("PENDING");
        assertThat(r.get("days").asInt()).isEqualTo(6);
        assertThat(r.get("reporting").get("id").asLong()).isEqualTo(boss.id());
        assertThat(r.get("reportingStatus").asText()).isEqualTo("PENDING");
        assertThat(r.get("step").asText()).isEqualTo("REPORTING");
        assertThat(r.get("handover").get("id").asLong()).isEqualTo(other.id());
        assertThat(lastNote(boss.token()).get("message").asText()).contains("Work handed over to Leave Bystander");
        call(emp.token(), post("/api/leave-requests"), map("startDate", nextMonday.plusDays(7).toString(), "endDate", nextMonday.plusDays(7).toString(),
                "reason", "Trip", "reportingId", boss.id(), "leaveType", "UNPAID", "handoverId", emp.id())).andExpect(status().isBadRequest());   // not yourself
        call(emp.token(), post("/api/leave-requests"), map("startDate", nextMonday.plusDays(7).toString(), "endDate", nextMonday.plusDays(7).toString(),
                "reason", "Trip", "reportingId", boss.id(), "leaveType", "UNPAID")).andExpect(status().isBadRequest());   // handover needed
        call(emp.token(), post("/api/leave-requests"), map("startDate", monday.toString(), "endDate", monday.toString(), "reason", "Again",
                "reportingId", boss.id(), "leaveType", "UNPAID", "handoverId", other.id())).andExpect(status().isBadRequest());   // already asked for these days

        // step 1: the reporting person is told and answers first; the approver sees it but must wait
        assertThat(lastNote(boss.token()).get("type").asText()).isEqualTo("LEAVE_REQUEST");
        assertThat(lastNote(boss.token()).get("message").asText()).contains("Leave Asker asked for unpaid leave").contains("6 days");
        // the approver is told at once too (to see it; they answer after the reporting person)
        assertThat(lastNote(approver.token()).get("message").asText()).contains("Leave Asker asked for unpaid leave")
                .contains("Waiting for Leave Boss (reporting person)");
        // the handover person does not see the request (only the approval notification later)
        call(other.token(), get("/api/leave-requests/to-approve"), null).andExpect(status().isForbidden());
        assertThat(ok(other.token(), get("/api/leave-requests/settings"), null).get("canReview").asBoolean()).isFalse();
        JsonNode bossSettings = ok(boss.token(), get("/api/leave-requests/settings"), null);
        assertThat(bossSettings.get("canReview").asBoolean()).isTrue();
        assertThat(bossSettings.get("iAmApprover").asBoolean()).isFalse();
        assertThat(bossSettings.get("waiting").asLong()).isEqualTo(1);
        assertThat(ok(approver.token(), get("/api/leave-requests/settings"), null).get("waiting").asLong()).isZero();
        assertThat(ok(boss.token(), get("/api/leave-requests/to-approve"), null).findValuesAsText("reason")).containsExactly("Sister's wedding");
        assertThat(ok(approver.token(), get("/api/leave-requests/to-approve"), null).findValuesAsText("reason")).contains("Sister's wedding");
        call(approver.token(), post("/api/leave-requests/" + id + "/approve"), null)
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message", containsString("Leave Boss")));
        // nobody else sees or decides requests: not the employee, not another admin
        call(emp.token(), get("/api/leave-requests/to-approve"), null).andExpect(status().isForbidden());
        call(other.token(), post("/api/leave-requests/" + id + "/approve"), map("note", "ok")).andExpect(status().isForbidden());
        call(admin, get("/api/leave-requests/to-approve"), null).andExpect(status().isForbidden());

        JsonNode first = ok(boss.token(), post("/api/leave-requests/" + id + "/approve"), map("note", "Fine by me"));
        assertThat(first.get("status").asText()).isEqualTo("PENDING");
        assertThat(first.get("reportingStatus").asText()).isEqualTo("APPROVED");
        assertThat(first.get("reportingNote").asText()).isEqualTo("Fine by me");
        assertThat(first.get("step").asText()).isEqualTo("APPROVER");
        call(boss.token(), post("/api/leave-requests/" + id + "/reject"), null).andExpect(status().isBadRequest());   // already answered
        assertThat(ok(emp.token(), get("/api/leaves"), null).size()).isZero();   // no leave yet
        assertThat(lastNote(emp.token()).get("message").asText()).contains("approved by Leave Boss (reporting person)").contains("final approval");
        assertThat(lastNote(approver.token()).get("message").asText()).contains("Leave Asker asked for leave").contains("waiting for your approval");
        assertThat(ok(approver.token(), get("/api/leave-requests/settings"), null).get("waiting").asLong()).isEqualTo(1);

        // changing the approver moves the waiting request to the new one (who is told), and back
        assertThat(ok(admin, put("/api/leave-requests/settings"), map("approverId", other.id())).get("waiting").asLong()).isZero();
        assertThat(lastNote(other.token()).get("message").asText()).contains("1 waiting request is now with you");
        assertThat(ok(other.token(), get("/api/leave-requests/to-approve"), null).get(0).get("approver").get("id").asLong()).isEqualTo(other.id());
        ok(admin, put("/api/leave-requests/settings"), map("approverId", approver.id()));
        assertThat(ok(approver.token(), get("/api/leave-requests/to-approve"), null).get(0).get("approver").get("id").asLong()).isEqualTo(approver.id());

        // step 2, approve: the leave is added, the employee is told, and it shows as approved in their requests
        JsonNode done = ok(approver.token(), post("/api/leave-requests/" + id + "/approve"), map("note", "Enjoy"));
        assertThat(done.get("status").asText()).isEqualTo("APPROVED");
        assertThat(done.get("decidedBy").get("id").asLong()).isEqualTo(approver.id());
        call(approver.token(), post("/api/leave-requests/" + id + "/reject"), null).andExpect(status().isBadRequest());
        JsonNode leaves = ok(emp.token(), get("/api/leaves"), null);
        assertThat(leaves.size()).isEqualTo(1);
        assertThat(leaves.get(0).get("startDate").asText()).isEqualTo(monday.toString());
        assertThat(lastNote(emp.token()).get("type").asText()).isEqualTo("LEAVE_DECIDED");
        assertThat(lastNote(emp.token()).get("message").asText()).contains("approved by Leave Approver").contains("Enjoy");
        assertThat(lastNote(other.token()).get("type").asText()).isEqualTo("LEAVE_HANDOVER");   // the handover person is told
        assertThat(lastNote(other.token()).get("message").asText()).contains("Leave Asker is on unpaid leave").contains("handed their work over to you");
        assertThat(ok(emp.token(), get("/api/leave-requests/mine"), null).get(0).get("status").asText()).isEqualTo("APPROVED");

        // the reporting person rejects: that ends it, the approver cannot approve it
        LocalDate later = nextMonday.plusDays(14);
        long second = ok(emp.token(), post("/api/leave-requests"), map("startDate", later.toString(), "endDate", later.toString(), "reason", "Exam",
                "reportingId", boss.id(), "leaveType", "UNPAID", "handoverId", other.id())).get("id").asLong();
        JsonNode no = ok(boss.token(), post("/api/leave-requests/" + second + "/reject"), map("note", "Busy week"));
        assertThat(no.get("status").asText()).isEqualTo("REJECTED");
        assertThat(no.get("reportingStatus").asText()).isEqualTo("REJECTED");
        assertThat(no.get("decidedBy").get("id").asLong()).isEqualTo(boss.id());
        assertThat(lastNote(emp.token()).get("message").asText()).contains("rejected by Leave Boss").contains("Busy week");
        call(approver.token(), post("/api/leave-requests/" + second + "/approve"), null).andExpect(status().isBadRequest());

        // the reporting person is the approver: one step only
        JsonNode one = ok(emp.token(), post("/api/leave-requests"), map("startDate", later.toString(), "endDate", later.toString(),
                "reason", "Exam once more", "reportingId", approver.id(), "leaveType", "UNPAID", "handoverId", other.id()));
        assertThat(one.get("reportingStatus").isNull()).isTrue();
        assertThat(one.get("step").asText()).isEqualTo("APPROVER");
        assertThat(ok(approver.token(), post("/api/leave-requests/" + one.get("id").asLong() + "/reject"), map("note", "No")).get("status").asText())
                .isEqualTo("REJECTED");

        // cancel
        long third = ok(emp.token(), post("/api/leave-requests"), map("startDate", later.toString(), "endDate", later.toString(), "reason", "Exam again",
                "reportingId", boss.id(), "leaveType", "UNPAID", "handoverId", other.id())).get("id").asLong();
        call(other.token(), post("/api/leave-requests/" + third + "/cancel"), null).andExpect(status().isNotFound());
        assertThat(ok(emp.token(), post("/api/leave-requests/" + third + "/cancel"), null).get("status").asText()).isEqualTo("CANCELLED");
        call(approver.token(), post("/api/leave-requests/" + third + "/approve"), null).andExpect(status().isBadRequest());
        assertThat(ok(emp.token(), get("/api/leaves"), null).size()).isEqualTo(1);
        ok(admin, delete("/api/holidays/" + holidayId), null);   // leave the other tests' calendar as it was
        call(admin, put("/api/leave-requests/settings"), map("approverId", null)).andExpect(status().isOk());
    }

    @Test
    void paidLeaveNeedsTheJoiningDateAndSixMonthsAndAWeeklyOffSwapsThatWeeksSunday() throws Exception {
        Person emp = person("Type Asker");
        Person boss = person("Type Boss");
        Person approver = person("Type Approver");
        ok(admin, put("/api/leave-requests/settings"), map("approverId", approver.id()));
        LocalDate today = LocalDate.now(OFFICE);
        LocalDate wednesday = today.plusDays(7);
        while (wednesday.getDayOfWeek() != DayOfWeek.WEDNESDAY) wednesday = wednesday.plusDays(1);
        LocalDate thursday = wednesday.plusDays(1);
        LocalDate later = wednesday.plusDays(28);
        java.util.function.Function<Object[], Map<String, Object>> ask = kv -> {
            Map<String, Object> m = map("reason", "Test", "reportingId", boss.id(), "handoverId", boss.id());
            for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
            return m;
        };

        // a type is needed
        call(emp.token(), post("/api/leave-requests"), ask.apply(new Object[]{"startDate", wednesday.toString(), "endDate", wednesday.toString()}))
                .andExpect(status().isBadRequest());
        // paid: no joining date yet
        call(emp.token(), post("/api/leave-requests"), ask.apply(new Object[]{"startDate", wednesday.toString(), "endDate", wednesday.toString(), "leaveType", "PAID"}))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message", containsString("joining date")));

        // only main admins save the joining date; the dashboard shows it
        call(emp.token(), put("/api/leave-requests/joining-date/" + emp.id()), map("joiningDate", today.minusMonths(2).toString()))
                .andExpect(status().isForbidden());
        call(boss.token(), put("/api/leave-requests/joining-date/" + emp.id()), map("joiningDate", today.minusMonths(2).toString()))
                .andExpect(status().isForbidden());   // a reporting person cannot
        // the leave approver can
        assertThat(ok(approver.token(), put("/api/leave-requests/joining-date/" + emp.id()), map("joiningDate", today.minusMonths(1).toString()))
                .get("joiningDate").asText()).isEqualTo(today.minusMonths(1).toString());
        call(admin, put("/api/leave-requests/joining-date/" + emp.id()), map("joiningDate", today.plusDays(1).toString()))
                .andExpect(status().isBadRequest());   // not in the future
        JsonNode b = ok(admin, put("/api/leave-requests/joining-date/" + emp.id()), map("joiningDate", today.minusMonths(2).toString()));
        assertThat(b.get("earned").asInt()).isZero();
        assertThat(b.get("paidFrom").asText()).isEqualTo(today.minusMonths(2).plusMonths(6).toString());
        // before 6 months: no paid leave
        call(emp.token(), post("/api/leave-requests"), ask.apply(new Object[]{"startDate", wednesday.toString(), "endDate", wednesday.toString(), "leaveType", "PAID"}))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message", containsString("6 months")));

        // joined 8 months ago: 1 at 6 months, 1 at 7, 1 at 8 = 3 paid leaves
        ok(admin, put("/api/leave-requests/joining-date/" + emp.id()), map("joiningDate", today.minusMonths(8).toString()));
        JsonNode mine = ok(emp.token(), get("/api/leave-requests/balance"), null);
        assertThat(mine.get("earned").asInt()).isEqualTo(3);
        assertThat(mine.get("balance").asInt()).isEqualTo(3);
        assertThat(mine.get("nextPaidOn").asText()).isEqualTo(today.minusMonths(8).plusMonths(9).toString());
        // 2 paid days: fine (waiting requests already count against the balance)
        JsonNode paid = ok(emp.token(), post("/api/leave-requests"), ask.apply(new Object[]{"startDate", later.toString(), "endDate", later.plusDays(1).toString(), "leaveType", "PAID"}));
        assertThat(paid.get("leaveType").asText()).isEqualTo("PAID");
        assertThat(ok(emp.token(), get("/api/leave-requests/balance"), null).get("balance").asInt()).isEqualTo(1);
        // 2 more: only 1 left, next month's cannot be taken early
        call(emp.token(), post("/api/leave-requests"), ask.apply(new Object[]{"startDate", later.plusDays(7).toString(), "endDate", later.plusDays(8).toString(), "leaveType", "PAID"}))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message", containsString("1 day of paid leave")));
        // cancelling gives them back
        ok(emp.token(), post("/api/leave-requests/" + paid.get("id").asLong() + "/cancel"), null);
        assertThat(ok(emp.token(), get("/api/leave-requests/balance"), null).get("balance").asInt()).isEqualTo(3);

        // half day: one day, paid or unpaid, counts 0.5
        LocalDate halfDay = later.plusDays(14);
        call(emp.token(), post("/api/leave-requests"), ask.apply(new Object[]{"startDate", halfDay.toString(), "endDate", halfDay.plusDays(1).toString(),
                "leaveType", "PAID", "halfDay", "FIRST"})).andExpect(status().isBadRequest());   // one day only
        call(emp.token(), post("/api/leave-requests"), ask.apply(new Object[]{"startDate", halfDay.toString(), "endDate", halfDay.toString(),
                "leaveType", "WEEKLY_OFF", "halfDay", "FIRST"})).andExpect(status().isBadRequest());   // not a weekly off
        JsonNode half = ok(emp.token(), post("/api/leave-requests"), ask.apply(new Object[]{"startDate", halfDay.toString(), "endDate", halfDay.toString(),
                "leaveType", "PAID", "halfDay", "SECOND"}));
        assertThat(half.get("days").asDouble()).isEqualTo(0.5);
        assertThat(half.get("halfDay").asText()).isEqualTo("SECOND");
        assertThat(lastNote(boss.token()).get("message").asText()).contains("half a day (second half)");
        assertThat(ok(emp.token(), get("/api/leave-requests/balance"), null).get("balance").asDouble()).isEqualTo(2.5);
        ok(boss.token(), post("/api/leave-requests/" + half.get("id").asLong() + "/approve"), null);
        ok(approver.token(), post("/api/leave-requests/" + half.get("id").asLong() + "/approve"), null);
        JsonNode halfLeave = null;
        for (JsonNode l : ok(emp.token(), get("/api/leaves"), null)) if (l.get("startDate").asText().equals(halfDay.toString())) halfLeave = l;
        assertThat(halfLeave).isNotNull();   // the leave is added for that afternoon

        // weekly off: one day only, then that week's Sunday is a working day; only one a week
        call(emp.token(), post("/api/leave-requests"), ask.apply(new Object[]{"startDate", wednesday.toString(), "endDate", thursday.toString(), "leaveType", "WEEKLY_OFF"}))
                .andExpect(status().isBadRequest());
        JsonNode off = ok(emp.token(), post("/api/leave-requests"), ask.apply(new Object[]{"startDate", wednesday.toString(), "endDate", wednesday.toString(), "leaveType", "WEEKLY_OFF"}));
        assertThat(off.get("workingSunday").asText()).isEqualTo(wednesday.plusDays(4).toString());
        assertThat(off.get("step").asText()).isEqualTo("REPORTING");   // the same approval steps
        call(emp.token(), post("/api/leave-requests"), ask.apply(new Object[]{"startDate", thursday.toString(), "endDate", thursday.toString(), "leaveType", "WEEKLY_OFF"}))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message", containsString("one a week")));
        ok(boss.token(), post("/api/leave-requests/" + off.get("id").asLong() + "/approve"), null);
        ok(approver.token(), post("/api/leave-requests/" + off.get("id").asLong() + "/approve"), null);

        // the dashboard: main admins and the approver; not employees
        call(emp.token(), get("/api/leave-requests/dashboard"), null).andExpect(status().isForbidden());
        JsonNode row = null;
        for (JsonNode x : ok(approver.token(), get("/api/leave-requests/dashboard"), null)) {
            if (x.get("employee").get("id").asLong() == emp.id()) row = x;
        }
        assertThat(row).isNotNull();
        assertThat(row.get("joiningDate").asText()).isEqualTo(today.minusMonths(8).toString());
        assertThat(row.get("weeklyOffs").asInt()).isEqualTo(1);
        assertThat(row.get("balance").asDouble()).isEqualTo(2.5);
        assertThat(row.get("paidTaken").asDouble()).isEqualTo(0.5);

        // the year record, month by month: the employee's own; admins and the approver see anyone's
        JsonNode year = ok(emp.token(), get("/api/leave-requests/year?year=" + wednesday.getYear()), null);
        assertThat(year.get("months").size()).isEqualTo(12);
        assertThat(year.get("weeklyOffs").asInt()).isEqualTo(1);
        assertThat(year.get("months").get(wednesday.getMonthValue() - 1).get("weeklyOffs").asInt()).isEqualTo(1);
        int earnedInYear = 0;
        for (JsonNode m : year.get("months")) earnedInYear += m.get("paidEarned").asInt();
        assertThat(year.get("paidEarned").asInt()).isEqualTo(earnedInYear);
        call(boss.token(), get("/api/leave-requests/year?employeeId=" + emp.id()), null).andExpect(status().isForbidden());
        assertThat(ok(approver.token(), get("/api/leave-requests/year?employeeId=" + emp.id()), null).get("employee").get("id").asLong())
                .isEqualTo(emp.id());
        call(admin, put("/api/leave-requests/settings"), map("approverId", null)).andExpect(status().isOk());
    }

    // ================================================================ personal notes

    @Test
    void notesArePrivateToTheOwnerEvenFromAdminsAndCanBeSentAsACopy() throws Exception {
        Person owner = person("Note Owner");
        Person friend = person("Note Friend");
        Person other = person("Note Stranger");

        call(owner.token(), post("/api/notes"), map("title", " ", "body", "  ")).andExpect(status().isBadRequest());   // empty
        JsonNode n = read(call(owner.token(), post("/api/notes"), map("title", "Bank", "body", "IFSC HDFC0001 " + "https://netbanking.example"))
                .andExpect(status().isCreated()).andReturn());
        long id = n.get("id").asLong();
        assertThat(ok(owner.token(), get("/api/notes"), null).findValuesAsText("title")).containsExactly("Bank");

        // nobody else sees or changes it: not another employee, not an admin
        assertThat(ok(other.token(), get("/api/notes"), null)).isEmpty();
        assertThat(ok(admin, get("/api/notes"), null).findValuesAsText("title")).doesNotContain("Bank");
        call(other.token(), put("/api/notes/" + id), map("title", "Hacked", "body", "x")).andExpect(status().isNotFound());
        call(admin, put("/api/notes/" + id), map("title", "Hacked", "body", "x")).andExpect(status().isNotFound());
        call(admin, delete("/api/notes/" + id), null).andExpect(status().isNotFound());
        call(other.token(), post("/api/notes/" + id + "/send"), map("toIds", List.of(other.id()))).andExpect(status().isNotFound());

        // pin and edit
        JsonNode edited = ok(owner.token(), put("/api/notes/" + id), map("title", "Bank details", "body", "IFSC HDFC0001", "pinned", true));
        assertThat(edited.get("pinned").asBoolean()).isTrue();

        // send a copy with a message; not to myself, not to nobody
        call(owner.token(), post("/api/notes/" + id + "/send"), map("toIds", List.of())).andExpect(status().isBadRequest());
        call(owner.token(), post("/api/notes/" + id + "/send"), map("toIds", List.of(owner.id()))).andExpect(status().isBadRequest());
        assertThat(ok(owner.token(), post("/api/notes/" + id + "/send"), map("toIds", List.of(friend.id()), "message", "For the transfer"))
                .get("sent").asInt()).isEqualTo(1);
        assertThat(lastNote(friend.token()).get("type").asText()).isEqualTo("NOTE_RECEIVED");
        assertThat(lastNote(friend.token()).get("message").asText()).contains("Note Owner sent you a note").contains("Bank details");
        assertThat(ok(friend.token(), get("/api/notes/received/unread"), null).get("unread").asLong()).isEqualTo(1);
        JsonNode got = ok(friend.token(), get("/api/notes/received"), null).get(0);
        assertThat(got.get("from").get("id").asLong()).isEqualTo(owner.id());
        assertThat(got.get("body").asText()).isEqualTo("IFSC HDFC0001");
        assertThat(got.get("message").asText()).isEqualTo("For the transfer");
        long gotId = got.get("id").asLong();

        // it is a copy: later changes by the owner do not reach it, and the friend still cannot see the owner's notes
        ok(owner.token(), put("/api/notes/" + id), map("title", "Bank details", "body", "changed later"));
        assertThat(ok(friend.token(), get("/api/notes/received"), null).get(0).get("body").asText()).isEqualTo("IFSC HDFC0001");
        assertThat(ok(friend.token(), get("/api/notes"), null)).isEmpty();
        // only the receiver sees what was sent to them
        assertThat(ok(other.token(), get("/api/notes/received"), null)).isEmpty();
        call(other.token(), post("/api/notes/received/" + gotId + "/save"), null).andExpect(status().isNotFound());

        // read, save to my notes, delete
        assertThat(ok(friend.token(), post("/api/notes/received/" + gotId + "/read"), null).get("read").asBoolean()).isTrue();
        assertThat(ok(friend.token(), get("/api/notes/received/unread"), null).get("unread").asLong()).isZero();
        call(friend.token(), post("/api/notes/received/" + gotId + "/save"), null).andExpect(status().isCreated());
        assertThat(ok(friend.token(), get("/api/notes"), null).findValuesAsText("body")).containsExactly("IFSC HDFC0001");
        call(friend.token(), delete("/api/notes/received/" + gotId), null).andExpect(status().isNoContent());
        assertThat(ok(friend.token(), get("/api/notes/received"), null)).isEmpty();
        call(owner.token(), delete("/api/notes/" + id), null).andExpect(status().isNoContent());
        assertThat(ok(owner.token(), get("/api/notes"), null)).isEmpty();
    }

    @Test
    void awardsShowOnTheEventsWallAndCongratulateEachWinnerOnce() throws Exception {
        Person winner = person("Award Winner");
        Person colleague = person("Award Colleague");
        String team = "Awards" + UUID.randomUUID().toString().substring(0, 6);
        long[] teamIds = new long[2];
        String[] teamTokens = new String[2];
        for (int i = 0; i < 2; i++) {
            String email = "team" + i + "." + UUID.randomUUID().toString().substring(0, 8) + "@company.com";
            JsonNode e = read(call(admin, post("/api/employees"), Map.of("fullName", "Team Member " + i, "email", email, "password", "Start@1234",
                    "role", "EMPLOYEE", "department", team)).andExpect(status().isCreated()).andReturn());
            teamIds[i] = e.get("id").asLong();
            teamTokens[i] = login(email, "Start@1234");
        }

        // only admins give awards; a badge and someone to give it to are needed
        call(colleague.token(), post("/api/achievements"), map("title", "Self award", "badge", "STAR", "personIds", List.of(colleague.id())))
                .andExpect(status().isForbidden());
        call(admin, post("/api/achievements"), map("title", "No badge", "badge", "NOPE", "personIds", List.of(winner.id()))).andExpect(status().isBadRequest());
        call(admin, post("/api/achievements"), map("title", "Nobody", "badge", "STAR", "personIds", List.of())).andExpect(status().isBadRequest());

        // to a person
        JsonNode a = read(call(admin, post("/api/achievements"), map("title", "Employee of the month", "badge", "TROPHY",
                "message", "Great work on the launch", "personIds", List.of(winner.id()))).andExpect(status().isCreated()).andReturn());
        long id = a.get("id").asLong();
        assertThat(lastNote(winner.token()).get("type").asText()).isEqualTo("ACHIEVEMENT");
        assertThat(lastNote(winner.token()).get("message").asText()).contains("Congratulations").contains("Employee of the month");

        // the winner sees the congratulations once; after closing it, it does not come back
        JsonNode unseen = ok(winner.token(), get("/api/achievements/unseen"), null);
        assertThat(unseen.findValuesAsText("title")).containsExactly("Employee of the month");
        assertThat(unseen.get(0).get("mine").asBoolean()).isTrue();
        assertThat(ok(colleague.token(), get("/api/achievements/unseen"), null)).isEmpty();
        assertThat(ok(winner.token(), post("/api/achievements/seen"), null).get("seen").asInt()).isEqualTo(1);
        assertThat(ok(winner.token(), get("/api/achievements/unseen"), null)).isEmpty();

        // everyone sees it on the wall; only admins may remove it
        JsonNode onWall = ok(colleague.token(), get("/api/achievements"), null).get(0);
        assertThat(onWall.get("id").asLong()).isEqualTo(id);
        assertThat(onWall.get("recipients").get(0).get("fullName").asText()).isEqualTo("Award Winner");
        assertThat(onWall.get("mine").asBoolean()).isFalse();
        assertThat(onWall.get("canDelete").asBoolean()).isFalse();
        call(colleague.token(), delete("/api/achievements/" + id), null).andExpect(status().isForbidden());

        // to a whole team: every active person in that department gets it
        JsonNode t = read(call(admin, post("/api/achievements"), map("title", "Best team of the quarter", "badge", "TEAMWORK",
                "department", team)).andExpect(status().isCreated()).andReturn());
        assertThat(t.get("team").asText()).isEqualTo(team);
        assertThat(t.get("recipients").findValuesAsText("id")).containsExactlyInAnyOrder(String.valueOf(teamIds[0]), String.valueOf(teamIds[1]));
        for (String token : teamTokens) {
            assertThat(ok(token, get("/api/achievements/unseen"), null).findValuesAsText("title")).containsExactly("Best team of the quarter");
            assertThat(lastNote(token).get("message").asText()).contains("Your team " + team);
        }
        call(admin, post("/api/achievements"), map("title", "Empty", "badge", "STAR", "department", "No Such Dept")).andExpect(status().isBadRequest());

        call(admin, delete("/api/achievements/" + id), null).andExpect(status().isNoContent());
        assertThat(ok(colleague.token(), get("/api/achievements"), null).findValuesAsText("title")).doesNotContain("Employee of the month");
    }

    @Test
    void adminsPostCompanyEventsEveryoneSeesThemAndIsRemindedTheDayBefore() throws Exception {
        Person staff = person("Event Viewer");
        java.time.LocalDate today = officeTime.today();
        String nextWeek = today.plusDays(7).toString();

        call(staff.token(), post("/api/company-events"), map("title", "Party", "kind", "CELEBRATION", "date", nextWeek)).andExpect(status().isForbidden());
        call(admin, post("/api/company-events"), map("title", "Old", "kind", "OTHER", "date", today.minusDays(1).toString())).andExpect(status().isBadRequest());
        call(admin, post("/api/company-events"), map("title", "Bad kind", "kind", "NOPE", "date", nextWeek)).andExpect(status().isBadRequest());
        call(admin, post("/api/company-events"), map("title", "Bad time", "kind", "OTHER", "date", nextWeek, "startTime", "11:00", "endTime", "10:00"))
                .andExpect(status().isBadRequest());

        JsonNode e = read(call(admin, post("/api/company-events"), map("title", "Health check camp", "kind", "HEALTH", "date", nextWeek,
                "startTime", "10:00", "endTime", "13:00", "place", "Conference room", "details", "Free BP and sugar test. Come fasting."))
                .andExpect(status().isCreated()).andReturn());
        long id = e.get("id").asLong();
        assertThat(lastNote(staff.token()).get("type").asText()).isEqualTo("COMPANY_EVENT");
        assertThat(lastNote(staff.token()).get("message").asText()).contains("New event: Health check camp").contains("10:00 AM to 1:00 PM").contains("Conference room");

        JsonNode list = ok(staff.token(), get("/api/company-events"), null);
        JsonNode mine = null;
        for (JsonNode x : list.get("upcoming")) if (x.get("id").asLong() == id) mine = x;
        assertThat(mine).isNotNull();
        assertThat(mine.get("daysAway").asLong()).isEqualTo(7);
        assertThat(mine.get("details").asText()).isEqualTo("Free BP and sugar test. Come fasting.");
        assertThat(mine.get("canEdit").asBoolean()).isFalse();
        call(staff.token(), delete("/api/company-events/" + id), null).andExpect(status().isForbidden());

        // moved to tomorrow: the reminder goes out once (from 9 am office time)
        ok(admin, put("/api/company-events/" + id), map("title", "Health check camp", "kind", "HEALTH", "date", today.plusDays(1).toString(),
                "startTime", "10:00", "place", "Conference room"));
        boolean afterNine = !java.time.LocalDateTime.ofInstant(officeTime.now(), officeTime.zone()).toLocalTime().isBefore(java.time.LocalTime.of(9, 0));
        int reminded = companyEvents.sendReminders();
        if (afterNine) {
            assertThat(reminded).isGreaterThanOrEqualTo(1);
            assertThat(lastNote(staff.token()).get("message").asText()).startsWith("⏰ Tomorrow: Health check camp");
            assertThat(companyEvents.sendReminders()).isZero();
        } else {
            assertThat(reminded).isZero();
        }

        call(admin, delete("/api/company-events/" + id), null).andExpect(status().isNoContent());
        assertThat(ok(staff.token(), get("/api/company-events"), null).get("upcoming").findValuesAsText("title")).doesNotContain("Health check camp");
    }

    static String tinyPng() throws Exception {
        java.awt.image.BufferedImage img = new java.awt.image.BufferedImage(40, 30, java.awt.image.BufferedImage.TYPE_INT_RGB);
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(img, "png", out);
        return java.util.Base64.getEncoder().encodeToString(out.toByteArray());
    }

    @Test
    void eventsCanHaveAPictureAndTheBulletinIsReadByEveryonePostedByAdmins() throws Exception {
        Person staff = person("Bulletin Reader");
        String nextWeek = officeTime.today().plusDays(7).toString();

        // an event with a picture: stored as JPEG, anyone signed in can load it; it can be removed again
        call(admin, post("/api/company-events"), map("title", "Bad pic", "kind", "OTHER", "date", nextWeek, "image", "bm90IGFuIGltYWdl"))
                .andExpect(status().isBadRequest());
        JsonNode ev = read(call(admin, post("/api/company-events"), map("title", "Exhibition with picture", "kind", "EXHIBITION",
                "date", nextWeek, "image", tinyPng(), "notify", false)).andExpect(status().isCreated()).andReturn());
        long imageId = ev.get("imageId").asLong();
        call(staff.token(), get("/api/images/" + imageId), null).andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "image/jpeg"));
        JsonNode changed = ok(admin, put("/api/company-events/" + ev.get("id").asLong()), map("title", "Exhibition with picture",
                "kind", "EXHIBITION", "date", nextWeek, "removeImage", true));
        assertThat(changed.get("imageId").isNull()).isTrue();
        call(staff.token(), get("/api/images/" + imageId), null).andExpect(status().isNotFound());
        call(admin, delete("/api/company-events/" + ev.get("id").asLong()), null).andExpect(status().isNoContent());

        // the bulletin starts with a sample post: the wide poster, no points
        JsonNode sample = null;
        for (JsonNode p : ok(staff.token(), get("/api/bulletins"), null)) if (p.get("title").asText().equals("Monthly bulletin (sample)")) sample = p;
        assertThat(sample).isNotNull();
        assertThat(sample.get("points").size()).isZero();
        call(staff.token(), get("/api/images/" + sample.get("imageId").asLong()), null).andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "image/svg+xml"))
                .andExpect(result -> assertThat(result.getResponse().getContentAsString()).contains("viewBox=\"0 0 1920 820\""));

        // only admins post; a post needs a picture; everyone is told
        call(staff.token(), post("/api/bulletins"), map("title", "Mine", "image", tinyPng())).andExpect(status().isForbidden());
        call(admin, post("/api/bulletins"), map("title", "Only points", "points", "Sales up 12%")).andExpect(status().isBadRequest());
        JsonNode b = read(call(admin, post("/api/bulletins"), map("title", "December news", "image", tinyPng()))
                .andExpect(status().isCreated()).andReturn());
        long firstImage = b.get("imageId").asLong();
        assertThat(lastNote(staff.token()).get("type").asText()).isEqualTo("BULLETIN");
        assertThat(lastNote(staff.token()).get("message").asText()).contains("New in the bulletin: December news");
        assertThat(ok(staff.token(), get("/api/bulletins"), null).get(0).get("title").asText()).isEqualTo("December news");
        assertThat(ok(staff.token(), get("/api/bulletins"), null).get(0).get("canEdit").asBoolean()).isFalse();

        // a new picture replaces the old one; the picture cannot just be removed
        call(admin, put("/api/bulletins/" + b.get("id").asLong()), map("title", "December news", "removeImage", true)).andExpect(status().isBadRequest());
        JsonNode withPic = ok(admin, put("/api/bulletins/" + b.get("id").asLong()), map("title", "December news", "image", tinyPng()));
        assertThat(withPic.get("imageId").asLong()).isNotEqualTo(firstImage);
        call(staff.token(), get("/api/images/" + firstImage), null).andExpect(status().isNotFound());
        call(staff.token(), delete("/api/bulletins/" + b.get("id").asLong()), null).andExpect(status().isForbidden());
        call(admin, delete("/api/bulletins/" + b.get("id").asLong()), null).andExpect(status().isNoContent());
        call(staff.token(), get("/api/images/" + withPic.get("imageId").asLong()), null).andExpect(status().isNotFound());
    }

    @Test
    void bloodGroupAndJoiningDateAreOnTheEmployeeRecordForTheIdCard() throws Exception {
        String email = "idcard." + UUID.randomUUID().toString().substring(0, 8) + "@company.com";
        call(admin, post("/api/employees"), Map.of("fullName", "Id Card", "email", email, "password", "Start@1234",
                "role", "EMPLOYEE", "bloodGroup", "XY")).andExpect(status().isBadRequest());
        JsonNode e = read(call(admin, post("/api/employees"), Map.of("fullName", "Id Card", "email", email, "password", "Start@1234",
                "role", "EMPLOYEE", "department", "IT", "bloodGroup", "b +")).andExpect(status().isCreated()).andReturn());
        assertThat(e.get("bloodGroup").asText()).isEqualTo("B+");
        assertThat(e.get("joiningDate").isNull()).isTrue();
        long id = e.get("id").asLong();
        ok(admin, put("/api/leave-requests/joining-date/" + id), map("joiningDate", "2025-01-01"));
        JsonNode again = ok(admin, get("/api/employees/" + id), null);
        assertThat(again.get("joiningDate").asText()).isEqualTo("2025-01-01");
        assertThat(again.get("bloodGroup").asText()).isEqualTo("B+");
    }

    @Test
    void mainAdminsSetTheLeavePolicyForEveryone() throws Exception {
        Person e = person("Policy Person");
        java.time.LocalDate today = officeTime.today();
        ok(admin, put("/api/leave-requests/joining-date/" + e.id()), map("joiningDate", today.minusMonths(3).toString()));
        assertThat(ok(e.token(), get("/api/leave-requests/balance"), null).get("earned").asInt()).isZero();   // default: 6 months first
        JsonNode s = ok(e.token(), get("/api/leave-requests/settings"), null);
        assertThat(s.get("paidAfterMonths").asInt()).isEqualTo(6);
        assertThat(s.get("paidPerMonth").asInt()).isEqualTo(1);

        call(e.token(), put("/api/leave-requests/policy"), map("paidAfterMonths", 2, "paidPerMonth", 2)).andExpect(status().isForbidden());
        call(admin, put("/api/leave-requests/policy"), map("paidAfterMonths", 30, "paidPerMonth", 1)).andExpect(status().isBadRequest());
        call(admin, put("/api/leave-requests/policy"), map("paidAfterMonths", 2, "paidPerMonth", 0)).andExpect(status().isBadRequest());
        try {
            JsonNode changed = ok(admin, put("/api/leave-requests/policy"), map("paidAfterMonths", 2, "paidPerMonth", 2));
            assertThat(changed.get("paidAfterMonths").asInt()).isEqualTo(2);
            // joined 3 months ago: earns 2 at the 2-month date and 2 more today
            JsonNode b = ok(e.token(), get("/api/leave-requests/balance"), null);
            assertThat(b.get("earned").asInt()).isEqualTo(4);
            assertThat(b.get("paidFrom").asText()).isEqualTo(today.minusMonths(1).toString());
        } finally {
            ok(admin, put("/api/leave-requests/policy"), map("paidAfterMonths", 6, "paidPerMonth", 1));
        }
    }
}
