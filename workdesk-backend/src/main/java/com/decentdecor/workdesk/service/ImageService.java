package com.decentdecor.workdesk.service;

import com.decentdecor.workdesk.entity.StoredImage;
import com.decentdecor.workdesk.exception.BadRequestException;
import com.decentdecor.workdesk.exception.NotFoundException;
import com.decentdecor.workdesk.repository.StoredImageRepository;
import com.decentdecor.workdesk.util.OfficeTime;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Base64;
import java.util.Iterator;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Pictures for events and bulletin posts. An upload (Base64 in JSON) is checked, made at most maxSide pixels on its
 * longest side and stored as JPEG, so what is kept and served is always a plain image.
 */
@Service
public class ImageService {
    private static final int MAX_INPUT_BYTES = 10 * 1024 * 1024;
    private static final int MAX_DIMENSION = 8000;

    private final StoredImageRepository images;
    private final OfficeTime time;

    public ImageService(StoredImageRepository images, OfficeTime time) {
        this.images = images;
        this.time = time;
    }

    @Transactional(readOnly = true)
    public StoredImage get(Long id) {
        return images.findById(id).orElseThrow(() -> NotFoundException.of("Image"));
    }

    /** Stores an uploaded picture; returns its id. */
    @Transactional
    public Long store(String base64, int maxSide) {
        StoredImage img = new StoredImage();
        img.setContentType("image/jpeg");
        img.setData(toJpeg(base64, maxSide));
        img.setCreatedAt(time.now());
        return images.save(img).getId();
    }

    @Transactional
    public void delete(Long id) {
        if (id != null) images.findById(id).ifPresent(images::delete);
    }

    static byte[] toJpeg(String base64, int maxSide) {
        if (base64 == null || base64.isBlank() || base64.length() > MAX_INPUT_BYTES * 4L / 3L + 8) {
            throw new BadRequestException("Choose an image smaller than 10 MB");
        }
        final byte[] input;
        try {
            input = Base64.getDecoder().decode(base64.trim());
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Choose a valid image file");
        }
        final BufferedImage source;
        try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(input))) {
            Iterator<ImageReader> readers = in == null ? null : ImageIO.getImageReaders(in);
            if (readers == null || !readers.hasNext()) throw new BadRequestException("Choose a valid image file (JPG or PNG)");
            ImageReader reader = readers.next();
            try {
                reader.setInput(in, true, true);
                int w = reader.getWidth(0);
                int h = reader.getHeight(0);
                if (w > MAX_DIMENSION || h > MAX_DIMENSION || (long) w * h > 40_000_000L) {
                    throw new BadRequestException("The image is too large (8000 × 8000 pixels at most)");
                }
                source = reader.read(0);
            } finally {
                reader.dispose();
            }
        } catch (IOException e) {
            throw new BadRequestException("Choose a valid image file");
        }
        if (source == null) throw new BadRequestException("Choose a valid image file");

        double scale = Math.min(1.0, (double) maxSide / Math.max(source.getWidth(), source.getHeight()));
        int width = Math.max(1, (int) Math.round(source.getWidth() * scale));
        int height = Math.max(1, (int) Math.round(source.getHeight() * scale));
        BufferedImage out = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        g.setColor(Color.WHITE);
        g.fillRect(0, 0, width, height);
        g.drawImage(source, 0, 0, width, height, null);
        g.dispose();
        try (ByteArrayOutputStream stream = new ByteArrayOutputStream()) {
            ImageIO.write(out, "jpeg", stream);
            return stream.toByteArray();
        } catch (IOException e) {
            throw new BadRequestException("Could not process this image");
        }
    }
}
