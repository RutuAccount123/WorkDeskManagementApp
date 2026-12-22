package com.decentdecor.workdesk.dto.employee;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/** A full employee record. Never contains the password. joiningDate: set on the Leave dashboard (may be null). */
public record EmployeeResponse(
        Long id,
        String employeeCode,
        String fullName,
        String email,
        String role,
        String department,
        String designation,
        String phone,
        boolean active,
        Instant createdAt,
        boolean departmentAdmin,
        List<String> accessibleDepartments,
        String bloodGroup,
        LocalDate joiningDate) {
}
