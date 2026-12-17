<?php

namespace App\Support;

use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/**
 * Stores and deletes artwork image files on the configured media disk.
 *
 * Locally this is the "public" disk, whose files are referenced as
 * "/storage/{key}". In production (no persistent disk) it is an
 * S3-compatible disk, whose files are referenced by their full public URL.
 * The stored reference is what goes in artwork_media.path / artworks.image.
 */
class MediaStorage
{
    private const LOCAL_PREFIX = '/storage/';

    public static function diskName(): string
    {
        return (string) config('filesystems.media_disk', 'public');
    }

    /**
     * Store an uploaded image and return the reference to persist.
     */
    public static function store(UploadedFile $file): string
    {
        $diskName = self::diskName();
        $key = $file->store('artworks', $diskName);

        if ($diskName === 'public') {
            return self::LOCAL_PREFIX.$key;
        }

        return self::disk()->url($key);
    }

    /**
     * Delete the file behind a stored reference, if this app owns it.
     * References to files elsewhere (e.g. seeded /images/...) are ignored.
     */
    public static function delete(string $reference): void
    {
        if (str_starts_with($reference, self::LOCAL_PREFIX)) {
            Storage::disk('public')->delete(
                substr($reference, strlen(self::LOCAL_PREFIX))
            );

            return;
        }

        if (self::diskName() === 'public') {
            return;
        }

        $baseUrl = rtrim(self::disk()->url(''), '/').'/';

        if (str_starts_with($reference, $baseUrl)) {
            self::disk()->delete(substr($reference, strlen($baseUrl)));
        }
    }

    private static function disk(): Filesystem
    {
        return Storage::disk(self::diskName());
    }
}
