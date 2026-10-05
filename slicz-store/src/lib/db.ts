import { createClient } from "@supabase/supabase-js";

// SuperCool managed database (public url + anon key).
const url = "https://prj8f753b26028eb96c6da0.databasepad.com";
const anonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6ImQzZTliZGZkLTM1ZTUtNGM3NC1iNTYxLWE0ZWY1NTAzZjBjOSJ9.eyJwcm9qZWN0SWQiOiJwcmo4Zjc1M2IyNjAyOGViOTZjNmRhMCIsInJvbGUiOiJhbm9uIiwiaWF0IjoxNzg3MTgyOTg2LCJleHAiOjIxMDI1NDI5ODYsImlzcyI6ImZhbW91cy5kYXRhYmFzZXBhZCIsImF1ZCI6ImZhbW91cy5jbGllbnRzIn0.prJUmJ0GKFo4lA7k7kvjC5wdWVcJ1DAvD_XlL2I0nxo";

export const db = createClient(url, anonKey);
export default db;
