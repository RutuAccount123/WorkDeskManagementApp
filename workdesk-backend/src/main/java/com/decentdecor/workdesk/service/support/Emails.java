package com.decentdecor.workdesk.service.support;

import com.decentdecor.workdesk.exception.BadRequestException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/** Email address lists typed by people: "a@x.com, b@y.com" (commas, semicolons, spaces or new lines). */
public final class Emails {
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final int MAX = 20;

    private Emails() {}

    /** The addresses, lower-cased, without duplicates. Empty text = no addresses. */
    public static List<String> parse(String text, String label) {
        Set<String> out = new LinkedHashSet<>();
        if (text == null) return List.of();
        for (String part : text.split("[,;\\s]+")) {
            String e = part.trim().toLowerCase();
            if (e.isEmpty()) continue;
            if (e.length() > 254 || !EMAIL.matcher(e).matches()) throw new BadRequestException(label + ": \"" + part.trim() + "\" is not an email address");
            out.add(e);
        }
        if (out.size() > MAX) throw new BadRequestException(label + ": at most " + MAX + " addresses");
        return new ArrayList<>(out);
    }

    /** Both lists together, without duplicates. */
    public static List<String> merge(List<String> a, List<String> b) {
        Set<String> out = new LinkedHashSet<>(a);
        out.addAll(b);
        return new ArrayList<>(out);
    }
}
