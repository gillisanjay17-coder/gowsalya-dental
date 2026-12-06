import { createHashRouter, RouterProvider, Navigate } from "react-router-dom";
import { AppShell, RequireRole } from "@/components/layout/AppShell";
import { Dashboard } from "@/pages/Dashboard";
import { PatientsPage } from "@/pages/Patients";
import { PatientProfile } from "@/pages/PatientProfile";
import { CaseSheetEditor } from "@/pages/CaseSheet";
import { CaseSheetsPage, TreatmentPlansPage, CostEstimationPage, BillingPage } from "@/pages/Modules";
import { MedicinePage } from "@/pages/Medicine";
import { AppointmentsPage } from "@/pages/Appointments";
import { LabWorkPage, RecallsPage, AIAssistantPage, IntegrationsPage, SupportPage, ViewerPage } from "@/pages/Clinic";
import { ReportsPage } from "@/pages/Reports";
import { SettingsPage } from "@/pages/Settings";
import { PrintPage } from "@/print/PrintPage";

const router = createHashRouter([
  { path: "/print/:kind/:id", element: <PrintPage /> },
  {
    path: "/",
    element: <AppShell />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: "patients", element: <PatientsPage /> },
      { path: "patients/new", element: <CaseSheetEditor /> },
      { path: "patients/:id", element: <PatientProfile /> },
      { path: "patients/:id/case-sheet", element: <CaseSheetEditor /> },
      { path: "case-sheets", element: <CaseSheetsPage /> },
      { path: "treatment-plans", element: <TreatmentPlansPage /> },
      { path: "cost-estimation", element: <CostEstimationPage /> },
      { path: "medicine", element: <RequireRole roles={["doctor"]}><MedicinePage /></RequireRole> },
      { path: "appointments", element: <AppointmentsPage /> },
      { path: "billing", element: <BillingPage /> },
      { path: "lab", element: <LabWorkPage /> },
      { path: "recalls", element: <RecallsPage /> },
      { path: "reports", element: <RequireRole roles={["doctor"]}><ReportsPage /></RequireRole> },
      { path: "ai", element: <AIAssistantPage /> },
      { path: "integrations", element: <RequireRole roles={["doctor"]}><IntegrationsPage /></RequireRole> },
      { path: "settings", element: <RequireRole roles={["doctor"]}><SettingsPage /></RequireRole> },
      { path: "support", element: <SupportPage /> },
      { path: "viewer", element: <RequireRole roles={["doctor"]}><ViewerPage /></RequireRole> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
