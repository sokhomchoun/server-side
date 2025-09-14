import { initializeApp } from "firebase/app";
import { getMessaging } from "firebase/messaging";

const firebaseConfig = {
  apiKey: "AIzaSyD1HVM_s6CwSy3XQUuMyNwjSe7FnnQciBE",
  authDomain: "push-notification-19b03.firebaseapp.com",
  projectId: "push-notification-19b03",
  storageBucket: "push-notification-19b03.firebasestorage.app",
  messagingSenderId: "987683948224",
  appId: "1:987683948224:web:a0141c8f74b0a5c26a4f25",
  measurementId: "G-G9DYK0HPLD"
};

const app = initializeApp(firebaseConfig);
export const messaging = getMessaging(app);
export default app;