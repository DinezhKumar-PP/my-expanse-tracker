package com.example.expensetracker;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.function.Supplier;

/** Keys that the app makes for itself, each in a file of its own that nobody else can read. */
public final class KeyFile {

    private KeyFile() {
    }

    /** What is in the file. On the first start, that is a new key. */
    public static byte[] readOrMake(Path file, Supplier<byte[]> newKey) throws IOException {
        if (Files.notExists(file)) {
            Files.createDirectories(file.toAbsolutePath().getParent());
            Files.write(file, newKey.get());
            if (file.getFileSystem().supportedFileAttributeViews().contains("posix")) { // Windows keeps home folders private
                Files.setPosixFilePermissions(file, PosixFilePermissions.fromString("rw-------"));
            }
        }
        return Files.readAllBytes(file);
    }
}
