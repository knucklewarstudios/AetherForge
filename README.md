# AetherForge

A visual configuration design hub for Aetheriam.

AetherForge helps server administrators import existing configuration packages, edit supported settings through intuitive panels, validate changes, and export configuration files. It generates files only; it does not connect to or modify a running Minecraft server.

## Product principles

- Visual-first configuration, with no YAML knowledge required for normal use.
- Aetheriam remains the source of truth for supported settings.
- Import and export preserve unknown settings wherever possible.
- Validation explains problems before files are generated.
- Version-aware schemas prevent unsupported settings from being emitted.
- Workspace drafts are separate from downloaded configuration files.

## Initial development

The first milestone establishes the application shell, design system, dashboard, navigation, and a configuration workspace. Configuration editing and file import/export will be added on top of this foundation.

## Status

Early foundation — not yet connected to production Aetheriam schemas.