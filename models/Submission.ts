// models/Submission.ts

export interface Submission {
  id: string;
  studentId: string;
  assignmentId: string;
  link?: string;      // GitHub URL, live URL, etc. Optional now that files can be submitted instead.
  files?: SubmissionFile[]; // uploaded files (stored privately in R2)
  submittedAt: string; // ISO datetime string
  isLate: boolean;      // judged at first submission; edits don't change it
  lastEditedAt?: string;         // most recent time the student changed the submission
  lateEditedAt?: string;         // most recent edit made after the due date
  editedAfterGradingAt?: string; // student changed it after it was graded; cleared when the instructor grades again
  gradedAt?: string;
  grade?: string;     // Instructor-assigned grade, e.g. "A", "85/100"
  feedback?: string;  // Instructor comment
}

export interface SubmissionFile {
  key: string;         // object key in R2 — never sent to the browser
  name: string;        // original file name
  size: number;        // bytes
  contentType: string;
}

/** A file as the browser sees it: no storage key. */
export type PublicSubmissionFile = Omit<SubmissionFile, "key">;

/** A submission as the browser sees it. */
export type PublicSubmission = Omit<Submission, "files"> & { files?: PublicSubmissionFile[] };
