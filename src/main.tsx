import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { consultas } from "./lib/consultas";
import "@fontsource-variable/inter";
import "@fontsource-variable/archivo/wdth.css";
import "./styles/tokens.css";
import "./styles/movimiento.css";
import "./styles/app.css";
import "./styles/paneles.css";
import "./styles/publico.css";
import App from "./App";
import Actualizar from "./components/Actualizar";
import { AuthProvider } from "./lib/auth";
import { ToastProvider } from "./components/Toast";
import "./lib/instalar";
import "./lib/deslizar";

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <QueryClientProvider client={consultas}>
      <BrowserRouter>
        <Actualizar />
        <AuthProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
