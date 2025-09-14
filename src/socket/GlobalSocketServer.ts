import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';

class GlobalSocketServer {
    private static io: SocketIOServer;
    private static clientConnections = new Map<string, string>();
    private static domainConnections  = new Map<string, Set<string>>();

    public static initialize(httpServer: HttpServer): void {
        if (!this.io) {
            this.io = new SocketIOServer(httpServer, {
                cors: {
                    origin: process.env.ALLOW_IP || '*',
                    methods: ['GET', 'POST'],
                },
            });

            this.io.on('connection', (socket: Socket) => {
                socket.on('register', (data: { email: string; domain: string }) => {
                    const normalizedEmail = data.email;
                    this.clientConnections.set(normalizedEmail, socket.id);

                    if (data.domain) {
                        if (!this.domainConnections.has(data.domain)) {
                            this.domainConnections.set(data.domain, new Set());
                        }
                        this.domainConnections.get(data.domain)!.add(socket.id);
                    }

                });

                // Handle disconnect
                socket.on('disconnect', () => {
                    // Remove from email map
                    for (const [email, sid] of this.clientConnections.entries()) {
                        if (sid === socket.id) {
                            this.clientConnections.delete(email);
                        }
                    }
                    // Remove from domain map
                    for (const [domain, socketSet] of this.domainConnections.entries()) {
                        if (socketSet.has(socket.id)) {
                            socketSet.delete(socket.id);
                            if (socketSet.size === 0) this.domainConnections.delete(domain);
                        }
                    }
                });
            });
        }
    };
    // get connected socket By email
    public static getConnectedSocketByEmail(email: string): string | undefined {
        return this.clientConnections.get(email);
    }

    // Get all socket IDs for a domain
    public static getConnectedSocketsByDomain(domain: string): string[] {
        return Array.from(this.domainConnections.get(domain) || []);
    }

    public static getIO(): SocketIOServer {
        if (!this.io) {
            throw new Error('Socket.IO server is not initialized.');
        }
        return this.io;
    }
}

export default GlobalSocketServer;
