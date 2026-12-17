<?php

namespace Tests\Feature;

use App\Support\MediaStorage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class MediaStorageTest extends TestCase
{
    public function test_public_disk_stores_and_deletes_by_local_storage_path(): void
    {
        Storage::fake('public');
        config(['filesystems.media_disk' => 'public']);

        $reference = MediaStorage::store(
            UploadedFile::fake()->create('artwork.jpg', 100, 'image/jpeg')
        );

        $this->assertStringStartsWith('/storage/artworks/', $reference);

        $key = substr($reference, strlen('/storage/'));
        Storage::disk('public')->assertExists($key);

        MediaStorage::delete($reference);

        Storage::disk('public')->assertMissing($key);
    }

    public function test_remote_disk_stores_and_deletes_by_public_url(): void
    {
        Storage::fake('s3', ['url' => 'https://cdn.example.test/bucket']);
        config(['filesystems.media_disk' => 's3']);

        $reference = MediaStorage::store(
            UploadedFile::fake()->create('artwork.jpg', 100, 'image/jpeg')
        );

        $this->assertStringStartsWith('https://cdn.example.test/bucket/artworks/', $reference);

        $key = substr($reference, strlen('https://cdn.example.test/bucket/'));
        Storage::disk('s3')->assertExists($key);

        MediaStorage::delete($reference);

        Storage::disk('s3')->assertMissing($key);
    }

    public function test_remote_disk_still_deletes_legacy_local_files(): void
    {
        Storage::fake('public');
        Storage::fake('s3', ['url' => 'https://cdn.example.test/bucket']);
        config(['filesystems.media_disk' => 's3']);

        Storage::disk('public')->put('artworks/old.jpg', 'x');

        MediaStorage::delete('/storage/artworks/old.jpg');

        Storage::disk('public')->assertMissing('artworks/old.jpg');
    }

    public function test_references_the_app_does_not_own_are_left_alone(): void
    {
        Storage::fake('s3', ['url' => 'https://cdn.example.test/bucket']);
        config(['filesystems.media_disk' => 's3']);

        Storage::disk('s3')->put('artworks/keep.jpg', 'x');

        MediaStorage::delete('/images/artworks/seeded.jpg');
        MediaStorage::delete('https://elsewhere.example.test/artworks/keep.jpg');

        Storage::disk('s3')->assertExists('artworks/keep.jpg');
    }
}
