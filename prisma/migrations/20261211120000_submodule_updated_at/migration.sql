-- Edits send back the updatedAt they read; a different stored value answers 409.
ALTER TABLE "submodulos" ADD COLUMN "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
