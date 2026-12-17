import { router } from '@inertiajs/react';
import {
    ChevronDown,
    ChevronUp,
    GripVertical,
    Star,
    Trash2,
    Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import type { ArtworkMedia } from '@/types/artwork-media';

interface Props {
    artworkSlug: string;
    media: ArtworkMedia[];
}

export default function ArtworkMediaManager({ artworkSlug, media }: Props) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = useState(false);
    const [isDragging, setIsDragging] = useState(false);

    const [draggedId, setDraggedId] = useState<number | null>(null);
    const [dropTargetId, setDropTargetId] = useState<number | null>(null);
    const [reordering, setReordering] = useState(false);
    // Optimistic order (media ids) shown while a drag reorder is being saved.
    const [pendingOrder, setPendingOrder] = useState<number[] | null>(null);

    const serverOrder = [...media].sort((a, b) => a.sort_order - b.sort_order);

    const sortedMedia = pendingOrder
        ? pendingOrder
              .map((id) => serverOrder.find((item) => item.id === id))
              .filter((item): item is ArtworkMedia => item !== undefined)
        : serverOrder;

    const uploadImages = async (files: File[]) => {
        const imageFiles = files.filter((file) =>
            file.type.startsWith('image/'),
        );

        if (!imageFiles.length) {
            return;
        }

        setUploading(true);

        try {
            for (const file of imageFiles) {
                const formData = new FormData();

                formData.append('image', file);

                await fetch(`/admin/artworks/${artworkSlug}/media`, {
                    method: 'POST',
                    body: formData,
                    headers: {
                        'X-CSRF-TOKEN':
                            document
                                .querySelector('meta[name="csrf-token"]')
                                ?.getAttribute('content') ?? '',
                        Accept: 'application/json',
                    },
                    credentials: 'same-origin',
                });
            }

            router.reload({
                only: ['artwork'],
            });
        } finally {
            setUploading(false);

            if (inputRef.current) {
                inputRef.current.value = '';
            }
        }
    };

    const setPrimary = async (item: ArtworkMedia) => {
        const response = await fetch(
            `/admin/artworks/${artworkSlug}/media/${item.id}`,
            {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN':
                        document
                            .querySelector('meta[name="csrf-token"]')
                            ?.getAttribute('content') ?? '',
                    Accept: 'application/json',
                },
                credentials: 'same-origin',
                body: JSON.stringify({
                    is_primary: true,
                }),
            },
        );

        if (!response.ok) {
            return;
        }

        router.reload({
            only: ['artwork'],
        });
    };

    const deleteMedia = async (item: ArtworkMedia) => {
        if (item.is_primary) {
            return;
        }

        if (!window.confirm('Delete this image?')) {
            return;
        }

        const response = await fetch(
            `/admin/artworks/${artworkSlug}/media/${item.id}`,
            {
                method: 'DELETE',
                headers: {
                    'X-CSRF-TOKEN':
                        document
                            .querySelector('meta[name="csrf-token"]')
                            ?.getAttribute('content') ?? '',
                    Accept: 'application/json',
                },
                credentials: 'same-origin',
            },
        );

        if (!response.ok) {
            return;
        }

        router.reload({
            only: ['artwork'],
        });
    };

    const requestReorder = (item: ArtworkMedia, direction: 'up' | 'down') =>
        fetch(`/admin/artworks/${artworkSlug}/media/${item.id}/reorder`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN':
                    document
                        .querySelector('meta[name="csrf-token"]')
                        ?.getAttribute('content') ?? '',
                Accept: 'application/json',
            },
            credentials: 'same-origin',
            body: JSON.stringify({
                direction,
            }),
        });

    const reorderMedia = async (
        item: ArtworkMedia,
        direction: 'up' | 'down',
    ) => {
        const response = await requestReorder(item, direction);

        if (!response.ok) {
            return;
        }

        router.reload({
            only: ['artwork'],
        });
    };

    /**
     * Moves an image to a new position using the existing neighbour-swap
     * endpoint: a move of N places is N sequential up/down requests for the
     * dragged image. Not atomic — on failure the reload shows the real order.
     */
    const moveMedia = async (item: ArtworkMedia, targetIndex: number) => {
        const fromIndex = serverOrder.findIndex(
            (candidate) => candidate.id === item.id,
        );

        if (fromIndex === -1 || fromIndex === targetIndex || reordering) {
            return;
        }

        const direction = targetIndex < fromIndex ? 'up' : 'down';
        const steps = Math.abs(targetIndex - fromIndex);

        const optimistic = serverOrder.map((candidate) => candidate.id);
        optimistic.splice(fromIndex, 1);
        optimistic.splice(targetIndex, 0, item.id);

        setPendingOrder(optimistic);
        setReordering(true);

        let failed = false;

        try {
            for (let step = 0; step < steps; step++) {
                const response = await requestReorder(item, direction);

                if (!response.ok) {
                    failed = true;
                    break;
                }
            }
        } catch {
            failed = true;
        }

        if (failed) {
            toast.error('Could not save the new image order.');
        }

        router.reload({
            only: ['artwork'],
            onFinish: () => {
                setPendingOrder(null);
                setReordering(false);
            },
        });
    };

    const isMediaDrag = (event: React.DragEvent) =>
        draggedId !== null && !event.dataTransfer.types.includes('Files');

    return (
        <section className="space-y-10">
            <div>
                <p className="mb-3 font-sans text-[13px] tracking-[0.12em] text-terracotta uppercase">
                    Media
                </p>
                <h2 className="font-display text-3xl font-light">
                    Artwork Images
                </h2>
                <p className="mt-3 text-sm text-muted-foreground">
                    Manage the images displayed for this artwork.
                </p>
            </div>

            <div className="space-y-6">
                <div
                    onDragOver={(event) => {
                        if (!event.dataTransfer.types.includes('Files')) {
                            return;
                        }

                        event.preventDefault();
                        setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(event) => {
                        event.preventDefault();
                        setIsDragging(false);
                        void uploadImages(Array.from(event.dataTransfer.files));
                    }}
                    className={`border border-dashed p-8 text-center transition-colors ${
                        isDragging
                            ? 'border-terracotta bg-[#f5f1ec]'
                            : 'border-stone bg-white'
                    }`}
                >
                    <p className="text-sm">Drag and drop artwork images here</p>

                    <p className="mt-2 text-xs text-muted">or</p>

                    <input
                        ref={inputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(event) =>
                            void uploadImages(
                                Array.from(event.target.files ?? []),
                            )
                        }
                    />

                    <button
                        type="button"
                        onClick={() => inputRef.current?.click()}
                        disabled={uploading}
                        className="mt-4 inline-flex h-11 items-center gap-2 bg-ink px-5 font-sans text-[12px] tracking-widest text-white uppercase transition-colors hover:bg-charcoal disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <Upload size={15} />
                        {uploading ? 'Uploading...' : 'Choose Images'}
                    </button>
                </div>

                {sortedMedia.length > 0 && (
                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        {sortedMedia.map((item, index) => (
                            <div
                                key={item.id}
                                draggable={!reordering}
                                onDragStart={(event) => {
                                    event.dataTransfer.effectAllowed = 'move';
                                    event.dataTransfer.setData(
                                        'text/plain',
                                        String(item.id),
                                    );
                                    setDraggedId(item.id);
                                }}
                                onDragEnd={() => {
                                    setDraggedId(null);
                                    setDropTargetId(null);
                                }}
                                onDragOver={(event) => {
                                    if (!isMediaDrag(event)) {
                                        return;
                                    }

                                    event.preventDefault();
                                    event.dataTransfer.dropEffect = 'move';
                                    setDropTargetId(item.id);
                                }}
                                onDragLeave={() =>
                                    setDropTargetId((current) =>
                                        current === item.id ? null : current,
                                    )
                                }
                                onDrop={(event) => {
                                    if (!isMediaDrag(event)) {
                                        return;
                                    }

                                    event.preventDefault();

                                    const dragged = serverOrder.find(
                                        (candidate) =>
                                            candidate.id === draggedId,
                                    );

                                    setDraggedId(null);
                                    setDropTargetId(null);

                                    if (dragged) {
                                        void moveMedia(dragged, index);
                                    }
                                }}
                                className={`overflow-hidden border bg-white transition-opacity ${
                                    dropTargetId === item.id &&
                                    draggedId !== item.id
                                        ? 'border-terracotta'
                                        : 'border-stone'
                                } ${draggedId === item.id ? 'opacity-40' : ''} ${
                                    reordering ? 'cursor-wait' : 'cursor-grab'
                                }`}
                            >
                                <div className="relative aspect-square bg-stone">
                                    <img
                                        src={item.path}
                                        alt=""
                                        draggable={false}
                                        className="h-full w-full object-cover"
                                    />
                                    <span
                                        className="absolute top-2 left-2 bg-white/90 p-1 text-muted-foreground"
                                        title="Drag to reorder"
                                    >
                                        <GripVertical size={14} />
                                    </span>
                                </div>
                                <div className="flex border-t border-stone">
                                    <button
                                        type="button"
                                        onClick={() => reorderMedia(item, 'up')}
                                        disabled={
                                            reordering ||
                                            item === sortedMedia[0]
                                        }
                                        className="flex-1 border-r border-stone p-3 text-muted-foreground transition-colors hover:bg-[#f5f1ec] hover:text-ink disabled:cursor-not-allowed disabled:bg-accent disabled:opacity-30"
                                        title="Move up"
                                    >
                                        <ChevronUp
                                            size={16}
                                            className="mx-auto"
                                        />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            reorderMedia(item, 'down')
                                        }
                                        disabled={
                                            reordering ||
                                            item ===
                                                sortedMedia[
                                                    sortedMedia.length - 1
                                                ]
                                        }
                                        className="flex-1 p-3 text-muted-foreground transition-colors hover:bg-[#f5f1ec] hover:text-ink disabled:cursor-not-allowed disabled:bg-accent disabled:opacity-30"
                                        title="Move down"
                                    >
                                        <ChevronDown
                                            size={16}
                                            className="mx-auto"
                                        />
                                    </button>
                                </div>
                                <div className="flex items-center justify-between gap-3 border-t border-stone p-4">
                                    <button
                                        type="button"
                                        onClick={() => setPrimary(item)}
                                        disabled={item.is_primary}
                                        className={
                                            item.is_primary
                                                ? 'inline-flex items-center gap-2 bg-[#f5f1ec] px-3 py-2 text-sm text-muted-foreground'
                                                : 'inline-flex items-center gap-2 border border-ink px-3 py-2 text-sm transition-colors hover:bg-ink hover:text-white'
                                        }
                                    >
                                        <Star
                                            size={15}
                                            fill={
                                                item.is_primary
                                                    ? 'currentColor'
                                                    : 'none'
                                            }
                                        />
                                        {item.is_primary
                                            ? 'Primary'
                                            : 'Set primary'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => deleteMedia(item)}
                                        disabled={item.is_primary}
                                        className="p-2 text-muted transition-colors hover:text-terracotta disabled:cursor-not-allowed disabled:opacity-30"
                                        title={
                                            item.is_primary
                                                ? 'The primary image cannot be deleted'
                                                : 'Delete image'
                                        }
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
}
