<?php

namespace Tests\Feature;

use App\Models\Artwork;
use App\Models\ArtworkMedia;
use App\Models\Category;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ArtworkMediaTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::factory()->create([
            'is_admin' => true,
        ]);
    }

    private function artwork(): Artwork
    {
        $category = Category::create([
            'name' => 'Drawing',
            'slug' => 'drawing',
        ]);

        return Artwork::create([
            'slug' => 'test-artwork',
            'title' => 'Test Artwork',
            'category_id' => $category->id,
            'image' => '/storage/artworks/primary.jpg',
            'description' => 'Test description',
            'artwork_date' => '2026-09-01',
        ]);
    }

    public function test_admin_can_add_artwork_media(): void
    {
        Storage::fake('public');

        $artwork = $this->artwork();

        $this->actingAs($this->admin());

        $response = $this->post(
            route('admin.artworks.media.store', $artwork),
            [
                'image' => UploadedFile::fake()->create(
                    'detail.jpg',
                    100,
                    'image/jpeg'
                ),
            ]
        );

        $response
            ->assertCreated()
            ->assertJsonPath('media.is_primary', false);

        $this->assertDatabaseHas('artwork_media', [
            'artwork_id' => $artwork->id,
            'is_primary' => false,
            'sort_order' => 0,
        ]);
    }

    public function test_admin_can_make_media_primary(): void
    {
        $artwork = $this->artwork();

        $primary = $artwork->media()->create([
            'path' => '/storage/artworks/primary.jpg',
            'sort_order' => 0,
            'is_primary' => true,
        ]);

        $secondary = $artwork->media()->create([
            'path' => '/storage/artworks/secondary.jpg',
            'sort_order' => 1,
            'is_primary' => false,
        ]);

        $this->actingAs($this->admin());

        $response = $this->putJson(
            route('admin.artworks.media.update', [
                'artwork' => $artwork,
                'media' => $secondary,
            ]),
            [
                'is_primary' => true,
            ]
        );

        $response->assertOk();

        $this->assertDatabaseHas('artwork_media', [
            'id' => $secondary->id,
            'is_primary' => true,
        ]);

        $this->assertDatabaseHas('artwork_media', [
            'id' => $primary->id,
            'is_primary' => false,
        ]);
    }

    public function test_primary_media_cannot_be_deleted(): void
    {
        $artwork = $this->artwork();

        $media = $artwork->media()->create([
            'path' => '/storage/artworks/primary.jpg',
            'sort_order' => 0,
            'is_primary' => true,
        ]);

        $this->actingAs($this->admin());

        $response = $this->deleteJson(
            route('admin.artworks.media.destroy', [
                'artwork' => $artwork,
                'media' => $media,
            ])
        );

        $response->assertStatus(422);

        $this->assertDatabaseHas('artwork_media', [
            'id' => $media->id,
        ]);
    }

    public function test_admin_can_delete_secondary_media(): void
    {
        Storage::fake('public');

        $artwork = $this->artwork();

        Storage::disk('public')->put(
            'artworks/secondary.jpg',
            'test'
        );

        $media = $artwork->media()->create([
            'path' => '/storage/artworks/secondary.jpg',
            'sort_order' => 1,
            'is_primary' => false,
        ]);

        $this->actingAs($this->admin());

        $response = $this->deleteJson(
            route('admin.artworks.media.destroy', [
                'artwork' => $artwork,
                'media' => $media,
            ])
        );

        $response->assertOk();

        $this->assertDatabaseMissing('artwork_media', [
            'id' => $media->id,
        ]);

        Storage::disk('public')->assertMissing(
            'artworks/secondary.jpg'
        );
    }

    public function test_first_upload_becomes_primary_when_artwork_has_no_cover(): void
    {
        Storage::fake('public');

        $artwork = $this->artwork();
        $artwork->update(['image' => null]);

        $this->actingAs($this->admin());

        $response = $this->post(
            route('admin.artworks.media.store', $artwork),
            [
                'image' => UploadedFile::fake()->create(
                    'cover.jpg',
                    100,
                    'image/jpeg'
                ),
            ]
        );

        $response
            ->assertCreated()
            ->assertJsonPath('media.is_primary', true);

        $this->assertSame(
            $response->json('media.path'),
            $artwork->fresh()->image
        );
    }

    public function test_public_artwork_page_includes_media_in_sort_order(): void
    {
        $artwork = $this->artwork();

        $artwork->media()->create([
            'path' => '/storage/artworks/second.jpg',
            'sort_order' => 1,
            'is_primary' => false,
        ]);

        $artwork->media()->create([
            'path' => '/storage/artworks/primary.jpg',
            'sort_order' => 0,
            'is_primary' => true,
        ]);

        $this->get(route('artwork.show', $artwork->slug))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('artwork')
                ->has('artwork.media', 2)
                ->where('artwork.media.0.path', '/storage/artworks/primary.jpg')
                ->where('artwork.media.1.path', '/storage/artworks/second.jpg')
            );
    }

    /**
     * @return list<string> media paths in sort order
     */
    private function mediaOrder(Artwork $artwork): array
    {
        return $artwork->media()->pluck('path')->all();
    }

    private function artworkWithFourImages(): Artwork
    {
        $artwork = $this->artwork();

        foreach (['a', 'b', 'c', 'd'] as $index => $name) {
            $artwork->media()->create([
                'path' => "/storage/artworks/{$name}.jpg",
                'sort_order' => $index,
                'is_primary' => $index === 0,
            ]);
        }

        return $artwork;
    }

    public function test_reorder_up_swaps_with_the_adjacent_image(): void
    {
        $artwork = $this->artworkWithFourImages();
        $last = $artwork->media()->where('path', '/storage/artworks/d.jpg')->firstOrFail();

        $this->actingAs($this->admin())
            ->putJson(route('admin.artworks.media.reorder', [$artwork->slug, $last->id]), [
                'direction' => 'up',
            ])
            ->assertOk();

        $this->assertSame([
            '/storage/artworks/a.jpg',
            '/storage/artworks/b.jpg',
            '/storage/artworks/d.jpg',
            '/storage/artworks/c.jpg',
        ], $this->mediaOrder($artwork));
    }

    public function test_reorder_down_swaps_with_the_adjacent_image(): void
    {
        $artwork = $this->artworkWithFourImages();
        $first = $artwork->media()->where('path', '/storage/artworks/a.jpg')->firstOrFail();

        $this->actingAs($this->admin())
            ->putJson(route('admin.artworks.media.reorder', [$artwork->slug, $first->id]), [
                'direction' => 'down',
            ])
            ->assertOk();

        $this->assertSame([
            '/storage/artworks/b.jpg',
            '/storage/artworks/a.jpg',
            '/storage/artworks/c.jpg',
            '/storage/artworks/d.jpg',
        ], $this->mediaOrder($artwork));
    }

    public function test_repeated_reorder_moves_an_image_several_places(): void
    {
        $artwork = $this->artworkWithFourImages();
        $last = $artwork->media()->where('path', '/storage/artworks/d.jpg')->firstOrFail();

        $this->actingAs($this->admin());

        foreach (range(1, 3) as $step) {
            $this->putJson(route('admin.artworks.media.reorder', [$artwork->slug, $last->id]), [
                'direction' => 'up',
            ])->assertOk();
        }

        $this->assertSame([
            '/storage/artworks/d.jpg',
            '/storage/artworks/a.jpg',
            '/storage/artworks/b.jpg',
            '/storage/artworks/c.jpg',
        ], $this->mediaOrder($artwork));
    }
}
