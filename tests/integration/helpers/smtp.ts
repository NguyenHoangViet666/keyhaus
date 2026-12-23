import { createServer, type AddressInfo } from "node:net";

/**
 * A mail server on this machine that accepts everything and keeps it, just
 * enough SMTP for nodemailer. Nothing leaves the computer.
 */
export async function startSmtp(): Promise<{
  port: number;
  mails: string[];
  close: () => Promise<void>;
}> {
  const mails: string[] = [];
  const server = createServer((socket) => {
    let buffer = "";
    let inBody = false;
    socket.setEncoding("utf8");
    socket.on("error", () => socket.destroy());
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      for (;;) {
        const end = buffer.indexOf(inBody ? "\r\n.\r\n" : "\r\n");
        if (end < 0) return;
        const part = buffer.slice(0, end);
        buffer = buffer.slice(end + (inBody ? 5 : 2));
        if (inBody) {
          mails.push(part);
          inBody = false;
          socket.write("250 kept\r\n");
        } else if (/^DATA/i.test(part)) {
          inBody = true;
          socket.write("354 go on\r\n");
        } else if (/^QUIT/i.test(part)) {
          socket.end("221 bye\r\n");
        } else {
          socket.write("250 ok\r\n");
        }
      }
    });
    socket.write("220 test\r\n");
  });
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  return {
    port: (server.address() as AddressInfo).port,
    mails,
    close: () =>
      new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      ),
  };
}
