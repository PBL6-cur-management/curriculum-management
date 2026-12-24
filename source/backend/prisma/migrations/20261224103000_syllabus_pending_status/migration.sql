-- Allow future-effective syllabi to wait in PENDING until their effective semester starts.
ALTER TYPE "SyllabusStatus" ADD VALUE IF NOT EXISTS 'PENDING';
