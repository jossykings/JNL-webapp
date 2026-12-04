"use client";

import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

export function ToastViewport() {
  return <ToastContainer position="top-right" autoClose={4000} theme="colored" />;
}