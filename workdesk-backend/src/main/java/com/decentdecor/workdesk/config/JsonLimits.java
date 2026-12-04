package com.decentdecor.workdesk.config;

import com.fasterxml.jackson.core.StreamReadConstraints;
import org.springframework.boot.autoconfigure.jackson.Jackson2ObjectMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Files are sent inside JSON as Base64 text. Jackson's default limit for one text value is 20 million characters
 * (about 15 MB of file); a 20 MB "How to claim" PDF is about 27 million, so allow 28 million.
 * The size of each file is still checked by the service that receives it.
 */
@Configuration
public class JsonLimits {
    static final int MAX_STRING_LENGTH = 28_000_000;

    @Bean
    Jackson2ObjectMapperBuilderCustomizer longBase64Strings() {
        return builder -> builder.postConfigurer(mapper -> mapper.getFactory().setStreamReadConstraints(
                StreamReadConstraints.builder().maxStringLength(MAX_STRING_LENGTH).build()));
    }
}
