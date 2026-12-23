import { createServer, type AddressInfo, type Socket } from "node:net";

/**
 * - `up`: accepts everything and keeps it.
 * - `busy`: "421 try again later", as a server that is overloaded or restarting.
 * - `hang`: takes the connection and says nothing, until `release()`.
 * - `reject`: does not know the recipient (550), for good.
 */
export type SmtpMode = "up" | "busy" | "hang" | "reject";

export type TestSmtp = {
  port: number;
  mails: string[];
  /** How the next connections are treated. */
  mode: SmtpMode;
  /** Connections taken since the last `reset`. */
  connections: () => number;
  /** Resolves once that many connections have come in. */
  connected: (count: number) => Promise<void>;
  /** Greets everyone who hangs, and is `up` from now on. */
  release: () => void;
  /** Back to `up`, with no mails and no connections counted. */
  reset: () => void;
  close: () => Promise<void>;
};

/**
 * A mail server on this machine, just enough SMTP for nodemailer. Nothing
 * leaves the computer.
 */
export async function startSmtp(): Promise<TestSmtp> {
  const sockets = new Set<Socket>();
  const hanging = new Set<Socket>();
  let waiters: Array<{ count: number; done: () => void }> = [];
  let taken = 0;

  const talk = (socket: Socket) => {
    let buffer = "";
    let inBody = false;
    socket.setEncoding("utf8");
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      for (;;) {
        const end = buffer.indexOf(inBody ? "\r\n.\r\n" : "\r\n");
        if (end < 0) return;
        const part = buffer.slice(0, end);
        buffer = buffer.slice(end + (inBody ? 5 : 2));
        if (inBody) {
          smtp.mails.push(part);
          inBody = false;
          socket.write("250 kept\r\n");
        } else if (/^DATA/i.test(part)) {
          inBody = true;
          socket.write("354 go on\r\n");
        } else if (/^QUIT/i.test(part)) {
          socket.end("221 bye\r\n");
        } else if (/^RCPT/i.test(part) && smtp.mode === "reject") {
          socket.write("550 5.1.1 no such mailbox\r\n");
        } else {
          socket.write("250 ok\r\n");
        }
      }
    });
    socket.write("220 test\r\n");
  };

  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => {
      sockets.delete(socket);
      hanging.delete(socket);
    });
    socket.on("error", () => socket.destroy());
    if (smtp.mode === "busy") socket.end("421 4.3.2 try again later\r\n");
    else if (smtp.mode === "hang") hanging.add(socket);
    else talk(socket);

    taken += 1;
    waiters = waiters.filter(({ count, done }) => {
      if (taken < count) return true;
      done();
      return false;
    });
  });
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );

  const smtp: TestSmtp = {
    port: (server.address() as AddressInfo).port,
    mails: [],
    mode: "up",
    connections: () => taken,
    connected: (count) =>
      taken >= count
        ? Promise.resolve()
        : new Promise((done) => waiters.push({ count, done })),
    release: () => {
      smtp.mode = "up";
      for (const socket of hanging) talk(socket);
      hanging.clear();
    },
    reset: () => {
      smtp.mode = "up";
      smtp.mails.length = 0;
      taken = 0;
    },
    close: () =>
      new Promise((resolve, reject) => {
        for (const socket of hanging) socket.destroy();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
  return smtp;
}
