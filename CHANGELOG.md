# Changelog

All notable changes to this project will be documented here.

---

## [2026-12-17]

### Added

- Admin artwork media: drag-and-drop reordering (saved through the existing up/down reorder endpoint).
- Admin artwork create: multi-image selection with drag-drop, previews and removal; images upload after the artwork is created, first image becomes primary.

### Changed

- Creating an artwork now redirects to its edit page (previously the artwork list), so images upload against the server-stored slug.
- Admin artwork edit saves via a plain PUT; leftover single-image upload plumbing removed.

### Fixed

- Media reorder "up" swapped with the first image instead of the adjacent one when an artwork had 3+ images (relation's default ascending sort overrode the descending neighbour lookup). Added reorder tests.
- Dashboard recent artworks limited to exactly 3 in the backend query (was 5).
- Admin artwork list no longer stays on "Loading..." when the same search is re-submitted on page 1.
- Admin artwork create now shows server validation errors next to each field.

---

## [Unreleased]

### Added

- Initial project documentation.
- Project specification.
- Architecture documentation.
- Design system documentation.
- Development guidelines.
- Project status tracking.

### Technical

- Laravel 13 foundation.
- React + TypeScript frontend.
- Inertia.js integration.
- Tailwind CSS.
- Vite.
- Laravel authentication foundation.

---

## Changelog Rules

Use this format for future entries:

```text
## [Version or Date]

### Added
New features.

### Changed
Changes to existing functionality.

### Fixed
Bug fixes.

### Removed
Removed functionality.

### Technical
Important technical or architectural changes.
```

Keep entries concise and focused on meaningful project changes.
