/**
 * Sends the mail the backend needs to send. Today that is one message: the
 * six-digit code for a forgotten password. The transport is injected so the
 * suite runs offline, and so a real mail service can be plugged in later by
 * giving the server a Mailer (see HUMAN_TODO).
 */
export interface Mailer {
  sendPasswordResetCode(to: string, code: string): Promise<void>;
}

/**
 * Development only: writes the code to the server's own output instead of
 * sending mail, so the whole flow can be tried on one computer with no mail
 * service. It must never be used in a deployment, a code in a log is a code
 * anyone with the log can use.
 */
export function createLogMailer(write: (line: string) => void = (l) => process.stdout.write(`${l}\n`)): Mailer {
  return {
    async sendPasswordResetCode(to, code) {
      write(`[dev mailer] password reset code for ${to}: ${code}`);
    },
  };
}
