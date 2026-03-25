import './globals.css';
import { AppProvider } from './context/AppContext';

export const metadata = {
  title: 'QA TestForge — AI-Powered Test Case Generator',
  description: 'Generate comprehensive test cases using AI. Supports Gemini and ChatGPT. E2E, API, UI, and edge case coverage.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <AppProvider>
          {children}
        </AppProvider>
      </body>
    </html>
  );
}
