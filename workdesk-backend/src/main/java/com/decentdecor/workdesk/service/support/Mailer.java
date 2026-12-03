package com.decentdecor.workdesk.service.support;

import com.decentdecor.workdesk.util.Texts;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

/**
 * Sends plain-text emails through the SMTP server in the settings (WD_MAIL_HOST ...).
 * Without a mail server set up, nothing is sent and the caller is told so.
 */
@Component
public class Mailer {
    private static final Logger log = LoggerFactory.getLogger(Mailer.class);

    private final ObjectProvider<JavaMailSender> sender;
    private final String host;
    private final String from;

    public Mailer(ObjectProvider<JavaMailSender> sender,
                  @Value("${spring.mail.host:}") String host,
                  @Value("${wd.mail.from:}") String from,
                  @Value("${spring.mail.username:}") String username) {
        this.sender = sender;
        this.host = host == null ? "" : host.trim();
        this.from = Texts.isBlank(from) ? (username == null ? "" : username.trim()) : from.trim();
    }

    public boolean isConfigured() {
        return !host.isEmpty() && sender.getIfAvailable() != null;
    }

    /** What happened: sent, or why not (error text). */
    public record Result(boolean sent, String error) {
    }

    public Result send(List<String> to, String subject, String body) {
        if (!isConfigured()) return new Result(false, "Email is not set up on the server");
        if (to.isEmpty()) return new Result(false, "No one to send it to");
        SimpleMailMessage m = new SimpleMailMessage();
        if (!from.isEmpty()) m.setFrom(from);
        m.setTo(to.toArray(String[]::new));
        m.setSubject(subject);
        m.setText(body);
        try {
            sender.getObject().send(m);
            return new Result(true, "");
        } catch (MailException e) {
            log.warn("Could not send email \"{}\" to {}: {}", subject, to, e.getMessage());
            String reason = e.getMostSpecificCause().getMessage();
            return new Result(false, reason == null ? "The mail server refused it" : reason);
        }
    }
}
