export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly messageTh: string;
  public readonly messageEn: string;

  constructor(status: number, code: string, messageTh: string, messageEn: string) {
    super(messageEn);
    this.status = status;
    this.code = code;
    this.messageTh = messageTh;
    this.messageEn = messageEn;
  }
}

