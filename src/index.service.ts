import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import routes from './routes/api';
import GlobalSocketServer from './socket/GlobalSocketServer';
import "./services/reminderCronService";

const app = express();
const server = http.createServer(app);

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/api/v1/@config', routes);
  
GlobalSocketServer.initialize(server);

const PORT = parseInt(process.env.PORT || '8088', 10);
server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running on http://0.0.0.0:${PORT}`);
});
