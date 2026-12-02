export type SessionAttachment = {
  id: string;
  name: string;
  mime: string;
  size: number;
  sha256: string;
  createdAt: string;
};

export type Session = {
  id: string;
  note: string;
  details?: string;
  attachments?: SessionAttachment[];
  rounds: number;
  minutes: number;
  device: string;
  startedAt: string | null;
  endedAt: string | null;
  updatedAt: string | null;
  deleted?: boolean;
};

export type AuthUser = {
  id: number;
  username: string;
  displayName?: string;
};

export type AuthState = {
  token: string;
  user: AuthUser;
  apiBase: string;
};
