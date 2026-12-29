// models/Assignment.ts

import type { FileCategory, SubmissionType } from "@/lib/fileTypes";

export interface Assignment {
  id: string;
  classroomId: string; // which classroom this assignment belongs to
  title: string;
  description: string;
  dueDate: string;     // ISO date string e.g. "2026-04-30"
  createdAt: string;   // ISO datetime string
  submissionType?: SubmissionType; // what students hand in; missing = "link" (assignments from before file uploads)
  fileTypes?: FileCategory[];      // allowed file kinds when files are accepted; missing/empty = all
}
