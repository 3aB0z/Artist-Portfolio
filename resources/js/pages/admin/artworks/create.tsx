import { router, useForm } from '@inertiajs/react';
import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import InputError from '@/components/input-error';
import type { AdminArtwork } from '@/types/artwork';
import type { Category } from '@/types/category';

interface Props {
    categories: Category[];
}

interface SelectedImage {
    id: string;
    file: File;
    preview: string;
}

function csrfToken(): string {
    return (
        document
            .querySelector('meta[name="csrf-token"]')
            ?.getAttribute('content') ?? ''
    );
}

async function uploadErrorMessage(response: Response): Promise<string> {
    try {
        const body = await response.json();

        return body?.errors?.image?.[0] ?? body?.message ?? response.statusText;
    } catch {
        return response.statusText || `HTTP ${response.status}`;
    }
}

/**
 * Uploads images one at a time through the existing media endpoint so the
 * server assigns sort order in selection order (and makes the first one
 * primary). Runs after Inertia has already navigated to the edit page, so
 * progress and failures are reported through the global toaster.
 */
async function uploadSelectedImages(slug: string, files: File[]) {
    const toastId = toast.loading(
        `Uploading ${files.length} image${files.length === 1 ? '' : 's'}...`,
    );
    const failures: string[] = [];

    for (const file of files) {
        try {
            const formData = new FormData();

            formData.append('image', file);

            const response = await fetch(
                `/admin/artworks/${encodeURIComponent(slug)}/media`,
                {
                    method: 'POST',
                    body: formData,
                    headers: {
                        'X-CSRF-TOKEN': csrfToken(),
                        Accept: 'application/json',
                    },
                    credentials: 'same-origin',
                },
            );

            if (!response.ok) {
                failures.push(
                    `${file.name}: ${await uploadErrorMessage(response)}`,
                );
            }
        } catch {
            failures.push(`${file.name}: network error`);
        }
    }

    if (failures.length) {
        toast.error(
            `${failures.length} of ${files.length} image${files.length === 1 ? '' : 's'} failed to upload`,
            {
                id: toastId,
                description: failures.join('\n'),
                duration: Infinity,
                closeButton: true,
            },
        );
    } else {
        toast.success('Artwork created with images.', { id: toastId });
    }

    // Refresh the media manager only if the user is still on this artwork.
    if (
        window.location.pathname ===
        `/admin/artworks/${encodeURIComponent(slug)}/edit`
    ) {
        router.reload({ only: ['artwork'] });
    }
}

export default function Create({ categories }: Props) {
    const form = useForm({
        slug: '',
        title: '',
        category_id: categories[0]?.id ?? 0,
        description: '',
        artwork_date: '',
        started_at: '',
        completed_at: '',
        duration: '',
        price: '',
    });

    const [selectedImages, setSelectedImages] = useState<SelectedImage[]>([]);
    const [isDragging, setIsDragging] = useState(false);

    // A ref blocks a second submit synchronously, before `form.processing`
    // has re-rendered; it stays set once the artwork has been created.
    const submittingRef = useRef(false);
    const [submitting, setSubmitting] = useState(false);

    const nextImageId = useRef(0);

    // Mirror of the current previews so the unmount cleanup can revoke them.
    const previewsRef = useRef<string[]>([]);

    useEffect(() => {
        previewsRef.current = selectedImages.map((image) => image.preview);
    }, [selectedImages]);

    useEffect(() => {
        return () => {
            previewsRef.current.forEach((url) => URL.revokeObjectURL(url));
        };
    }, []);

    function addImages(files: File[]) {
        if (submittingRef.current) {
            return;
        }

        // Convenience filter only; the media endpoint validates each file.
        const newImages = files
            .filter((file) => file.type.startsWith('image/'))
            .map((file) => ({
                id: `image-${++nextImageId.current}`,
                file,
                preview: URL.createObjectURL(file),
            }));

        if (newImages.length) {
            setSelectedImages((current) => [...current, ...newImages]);
        }
    }

    function handleImageChange(event: React.ChangeEvent<HTMLInputElement>) {
        addImages(Array.from(event.target.files ?? []));
        event.target.value = '';
    }

    function removeSelectedImage(id: string) {
        const image = selectedImages.find((item) => item.id === id);

        if (image) {
            URL.revokeObjectURL(image.preview);
        }

        setSelectedImages((current) =>
            current.filter((item) => item.id !== id),
        );
    }

    function handleSubmit(event: React.SyntheticEvent<HTMLFormElement>) {
        event.preventDefault();

        if (submittingRef.current) {
            return;
        }

        submittingRef.current = true;
        setSubmitting(true);

        const files = selectedImages.map((image) => image.file);

        form.post('/admin/artworks', {
            onSuccess: (page) => {
                // The server redirects to the new artwork's edit page; use the
                // slug it stored rather than the (possibly untrimmed) input.
                const artwork = page.props.artwork as AdminArtwork | undefined;

                if (!artwork?.slug || !files.length) {
                    return;
                }

                void uploadSelectedImages(artwork.slug, files);
            },
            onError: () => {
                submittingRef.current = false;
                setSubmitting(false);
            },
            onCancel: () => {
                submittingRef.current = false;
                setSubmitting(false);
            },
        });
    }

    const busy = submitting || form.processing;

    return (
        <main className="mx-auto w-full max-w-300 px-6 py-12 md:px-8 md:py-16">
            <div>
                <p className="mb-4 font-sans text-[13px] tracking-[0.12em] text-terracotta uppercase">
                    Portfolio
                </p>

                <h1 className="font-display text-4xl leading-none font-light md:text-5xl">
                    Create Artwork
                </h1>

                <p className="mt-4 max-w-xl text-sm leading-7 text-muted-foreground">
                    Add a new piece to the artist's collection.
                </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-12 max-w-4xl">
                <div className="border-y border-stone">
                    <div className="grid gap-8 border-b border-stone py-8 md:grid-cols-2">
                        <div>
                            <label className="font-sans text-[13px] tracking-widest uppercase">
                                Title
                            </label>

                            <input
                                type="text"
                                value={form.data.title}
                                onChange={(e) =>
                                    form.setData('title', e.target.value)
                                }
                                className="mt-3 h-12 w-full border border-stone bg-white px-4 text-sm transition-colors outline-none focus:border-terracotta"
                            />

                            <InputError
                                message={form.errors.title}
                                className="mt-2"
                            />
                        </div>

                        <div>
                            <label className="font-sans text-[13px] tracking-widest uppercase">
                                Slug
                            </label>

                            <input
                                type="text"
                                value={form.data.slug}
                                onChange={(e) =>
                                    form.setData('slug', e.target.value)
                                }
                                className="mt-3 h-12 w-full border border-stone bg-white px-4 text-sm transition-colors outline-none focus:border-terracotta"
                            />

                            <InputError
                                message={form.errors.slug}
                                className="mt-2"
                            />
                        </div>
                    </div>

                    <div className="border-b border-stone py-8">
                        <label className="font-sans text-[13px] tracking-widest uppercase">
                            Category
                        </label>

                        <select
                            value={form.data.category_id}
                            onChange={(e) =>
                                form.setData(
                                    'category_id',
                                    Number(e.target.value),
                                )
                            }
                            className="mt-3 h-12 w-full border border-stone bg-white px-4 text-sm transition-colors outline-none focus:border-terracotta"
                        >
                            {categories.map((category) => (
                                <option key={category.id} value={category.id}>
                                    {category.name}
                                </option>
                            ))}
                        </select>

                        <InputError
                            message={form.errors.category_id}
                            className="mt-2"
                        />
                    </div>

                    <div className="border-b border-stone py-8">
                        <label className="font-sans text-[13px] tracking-widest uppercase">
                            Images
                        </label>

                        <p className="mt-2 text-xs text-muted-foreground">
                            Uploaded after the artwork is created, in the order
                            shown. The first image becomes the primary image.
                        </p>

                        <div
                            onDragOver={(event) => {
                                event.preventDefault();

                                if (!busy) {
                                    setIsDragging(true);
                                }
                            }}
                            onDragLeave={() => setIsDragging(false)}
                            onDrop={(event) => {
                                event.preventDefault();
                                setIsDragging(false);
                                addImages(Array.from(event.dataTransfer.files));
                            }}
                            className={`mt-3 border border-dashed p-8 text-center transition-colors ${
                                isDragging
                                    ? 'border-terracotta bg-[#f5f1ec]'
                                    : 'border-stone bg-white'
                            }`}
                        >
                            <p className="text-sm">
                                Drag and drop artwork images here
                            </p>

                            <p className="mt-2 text-xs text-muted">or</p>

                            <label
                                className={`mt-4 inline-flex h-11 items-center bg-ink px-5 font-sans text-[12px] tracking-widest text-white uppercase transition-colors hover:bg-charcoal ${
                                    busy
                                        ? 'cursor-not-allowed opacity-50'
                                        : 'cursor-pointer'
                                }`}
                            >
                                Choose Images
                                <input
                                    type="file"
                                    accept="image/*"
                                    multiple
                                    disabled={busy}
                                    onChange={handleImageChange}
                                    className="hidden"
                                />
                            </label>
                        </div>

                        {selectedImages.length > 0 && (
                            <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3">
                                {selectedImages.map((image, index) => (
                                    <div
                                        key={image.id}
                                        className="relative bg-stone p-2"
                                    >
                                        <img
                                            src={image.preview}
                                            alt={image.file.name}
                                            className="aspect-square w-full object-cover"
                                        />

                                        {index === 0 && (
                                            <span className="absolute bottom-3 left-3 bg-white px-2 py-1 font-sans text-[10px] tracking-widest uppercase">
                                                Primary
                                            </span>
                                        )}

                                        <button
                                            type="button"
                                            onClick={() =>
                                                removeSelectedImage(image.id)
                                            }
                                            disabled={busy}
                                            className="absolute top-3 right-3 inline-flex items-center gap-1 bg-ink px-3 py-2 font-sans text-[11px] tracking-widest text-white uppercase transition-colors hover:bg-charcoal disabled:cursor-not-allowed disabled:opacity-50"
                                            title={`Remove ${image.file.name}`}
                                        >
                                            <X size={12} />
                                            Remove
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="border-b border-stone py-8">
                        <label className="font-sans text-[13px] tracking-widest uppercase">
                            Description
                        </label>

                        <textarea
                            value={form.data.description}
                            onChange={(e) =>
                                form.setData('description', e.target.value)
                            }
                            rows={6}
                            className="mt-3 w-full border border-stone bg-white px-4 py-3 text-sm leading-7 transition-colors outline-none focus:border-terracotta"
                        />

                        <InputError
                            message={form.errors.description}
                            className="mt-2"
                        />
                    </div>

                    <div className="grid gap-8 border-b border-stone py-8 md:grid-cols-2">
                        <div>
                            <label className="font-sans text-[13px] tracking-widest uppercase">
                                Artwork Date
                            </label>

                            <input
                                type="date"
                                value={form.data.artwork_date}
                                onChange={(e) =>
                                    form.setData('artwork_date', e.target.value)
                                }
                                className="mt-3 h-12 w-full border border-stone bg-white px-4 text-sm outline-none focus:border-terracotta"
                            />

                            <InputError
                                message={form.errors.artwork_date}
                                className="mt-2"
                            />
                        </div>

                        <div>
                            <label className="font-sans text-[13px] tracking-widest uppercase">
                                Duration
                            </label>

                            <input
                                type="text"
                                value={form.data.duration}
                                onChange={(e) =>
                                    form.setData('duration', e.target.value)
                                }
                                placeholder="e.g. 5 days"
                                className="mt-3 h-12 w-full border border-stone bg-white px-4 text-sm outline-none placeholder:text-muted-foreground focus:border-terracotta"
                            />

                            <InputError
                                message={form.errors.duration}
                                className="mt-2"
                            />
                        </div>

                        <div>
                            <label className="font-sans text-[13px] tracking-widest uppercase">
                                Started At
                            </label>

                            <input
                                type="date"
                                value={form.data.started_at}
                                onChange={(e) =>
                                    form.setData('started_at', e.target.value)
                                }
                                className="mt-3 h-12 w-full border border-stone bg-white px-4 text-sm outline-none focus:border-terracotta"
                            />

                            <InputError
                                message={form.errors.started_at}
                                className="mt-2"
                            />
                        </div>

                        <div>
                            <label className="font-sans text-[13px] tracking-widest uppercase">
                                Completed At
                            </label>

                            <input
                                type="date"
                                value={form.data.completed_at}
                                onChange={(e) =>
                                    form.setData('completed_at', e.target.value)
                                }
                                className="mt-3 h-12 w-full border border-stone bg-white px-4 text-sm outline-none focus:border-terracotta"
                            />

                            <InputError
                                message={form.errors.completed_at}
                                className="mt-2"
                            />
                        </div>
                    </div>

                    <div className="grid gap-8 py-8 md:grid-cols-2">
                        <div className="flex flex-col">
                            <label className="font-sans text-[13px] tracking-widest uppercase">
                                Price
                            </label>

                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={form.data.price}
                                onChange={(e) =>
                                    form.setData('price', e.target.value)
                                }
                                className="mt-3 h-12 w-full border border-stone bg-white px-4 text-sm outline-none focus:border-terracotta"
                            />

                            <InputError
                                message={form.errors.price}
                                className="mt-2"
                            />
                        </div>
                    </div>
                </div>

                <div className="mt-8 flex items-center gap-6">
                    <button
                        type="submit"
                        disabled={busy}
                        className="inline-flex h-12 items-center bg-terracotta px-7 font-sans text-[13px] tracking-widest text-white uppercase transition-colors hover:bg-terracotta-hover disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {busy ? 'Creating...' : 'Create Artwork'}
                    </button>

                    <a
                        href="/admin/artworks"
                        className="border-b border-ink pb-1 font-sans text-[13px] tracking-widest uppercase transition-colors hover:border-b-terracotta hover:text-terracotta"
                    >
                        Cancel
                    </a>
                </div>
            </form>
        </main>
    );
}
