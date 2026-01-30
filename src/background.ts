/// <reference types="chrome" />

// Create the context menu item on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "read-aloud",
    title: "Read Aloud with Kokoro",
    contexts: ["selection"]
  });
});

// Handle click
chrome.contextMenus.onClicked.addListener(async (info) => {
  if (info.menuItemId === "read-aloud" && info.selectionText) {
    try {
      await ensureOffscreenDocument();
      
      // Send text to the offscreen document to process
      chrome.runtime.sendMessage({
        type: "SPEAK",
        text: info.selectionText
      });
    } catch (e) {
      console.error("Failed to start TTS:", e);
    }
  }
});

// Helper to create the offscreen document (Hidden UI that runs the AI)
let creating: Promise<void> | null = null;
async function ensureOffscreenDocument() {
  const path = 'offscreen.html';
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [chrome.runtime.getURL(path)]
  });

  if (existingContexts.length > 0) {
    return;
  }

  // Create offscreen document
  if (creating) {
    await creating;
  } else {
    creating = chrome.offscreen.createDocument({
      url: path,
      reasons: [chrome.offscreen.Reason.AUDIO_PLAYBACK],
      justification: 'Running Kokoro TTS model and playing audio',
    });
    await creating;
    creating = null;
  }
}
