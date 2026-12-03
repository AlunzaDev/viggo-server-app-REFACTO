export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  htmlBody: string;
}

export interface EmailSender {
  sendEmail(options: SendEmailOptions): Promise<boolean>;
}
