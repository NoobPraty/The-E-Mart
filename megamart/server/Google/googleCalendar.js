// backend/google/googleCalendar.js
const { google } = require("googleapis");
const path = require("path");

const SERVICE_ACCOUNT_KEY = path.join(__dirname, "service-account.json");

// Scopes needed for creating events
const SCOPES = ["https://www.googleapis.com/auth/calendar"];

// Authenticate service account
const auth = new google.auth.GoogleAuth({
  keyFile: SERVICE_ACCOUNT_KEY,
  scopes: SCOPES,
});

// Google Calendar instance
const calendar = google.calendar({ version: "v3", auth });

// Function to create event
async function createCalendarEvent({ summary, description, startTime, endTime, calendarId }) {
  try {
    const event = {
      summary,
      description,
      start: {
        dateTime: startTime,
        timeZone: "Asia/Kolkata",
      },
      end: {
        dateTime: endTime,
        timeZone: "Asia/Kolkata",
      },
    };

    const response = await calendar.events.insert({
      calendarId,
      resource: event,
    });

    console.log("Google Calendar event created:", response.data.htmlLink);
    return response.data;
  } catch (error) {
    console.error("Google Calendar Event Error:", error);
    return null;
  }
}

module.exports = { createCalendarEvent };