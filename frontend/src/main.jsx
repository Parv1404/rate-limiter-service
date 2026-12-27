import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// import Dashboard from "./pages/dashboard.jsx";
import Dashboard from "./pages/dashboard/shell.jsx";
import Home from "./pages/home.jsx";
import SignIn from "./pages/signin.jsx";
import SignUp from "./pages/signup.jsx";
import VerifyOTP from "./pages/verify-otp.jsx";
import "./styles.css";

const page = window.location.pathname;
const Page =
  page === "/dashboard/shell"
    ? Dashboard
    : page === "/signup"
    ? SignUp
    : page === "/signin"
    ? SignIn
    : page === "/verify-otp" || page === "/verify"
    ? VerifyOTP
    : Home;

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Page />
  </StrictMode>
);
