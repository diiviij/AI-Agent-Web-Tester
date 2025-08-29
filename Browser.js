// ingestion.js (or agent.js)
import 'dotenv/config';
import { Agent, run, tool } from '@openai/agents';
import { z } from 'zod';
import { chromium } from 'playwright';

// ---- Browser boot ----
const browser = await chromium.launch({
  headless: false,
  chromiumSandbox: false, // Fixed: changed from true to false for better compatibility
  env: {},
  args: [
    '--disable-extensions', 
    '--disable-file-system',
    '--disable-web-security', // Added for better compatibility
    '--disable-features=VizDisplayCompositor'
  ],
});
const page = await browser.newPage();

// Set viewport size for consistency
await page.setViewportSize({ width: 1280, height: 720 });

// ---- Tools ----

// Always return a base64 screenshot of current viewport for the agent to "see" the UI
const takeScreenShot = tool({
  name: "takeScreenshot",
  description: "Capture the current page and save locally.",
  parameters: z.object({}),
  async execute() {
    const filePath = `screenshot-${Date.now()}.png`;
    await page.screenshot({ path: filePath, fullPage: false }); // Added fullPage: false for viewport only
    return `screenshot saved as ${filePath}`;
  },
});

// This project already opens the browser above, so this is a light health-check
const openBrowser = tool({
  name: 'open_browser',
  description: 'Ensures a browser and page are ready for automation.',
  parameters: z.object({}),
  async execute() {
    if (!page) throw new Error('Page not initialized');
    const size = await page.viewportSize();
    return { status: 'ready', viewport: size };
  },
});

const openURL = tool({
  name: 'open_url',
  description: 'Navigates the browser to the given URL and waits for the page to load.',
  parameters: z.object({
    url: z.string().describe('Fully qualified URL to open, e.g. https://example.com'),
    waitUntil: z
      .enum(['load', 'domcontentloaded', 'networkidle'])
      .nullable()
      .default('networkidle'), // Changed default to networkidle for better reliability
  }),
  async execute(input) {
    try {
      await page.goto(input.url, { 
        waitUntil: input.waitUntil,
        timeout: 30000 // Added timeout
      });
      const title = await page.title();
      const urlNow = page.url();
      return { title, url: urlNow };
    } catch (error) {
      return { error: error.message, url: input.url };
    }
  },
});

const clickOnScreen = tool({
  name: 'click_screen',
  description: 'Clicks on the screen with specified coordinates (relative to the viewport).',
  parameters: z.object({
    x: z.number().describe('X coordinate on the screen to click'),
    y: z.number().describe('Y coordinate on the screen to click'),
    delayMs: z.number().nullable().default(100).describe('Delay in ms before clicking'),
  }),
  async execute(input) {
    try {
      if (input.delayMs && input.delayMs > 0) {
        await page.waitForTimeout(input.delayMs);
      }
      
      // Move mouse to position first, then click
      await page.mouse.move(input.x, input.y);
      await page.waitForTimeout(100);
      await page.mouse.click(input.x, input.y);
      await page.waitForTimeout(300); // Longer delay after click
      
      return { clicked: true, at: { x: input.x, y: input.y } };
    } catch (error) {
      return { clicked: false, error: error.message, at: { x: input.x, y: input.y } };
    }
  },
});

const doubleClickOnScreen = tool({
  name: 'double_click_screen',
  description: 'Double-clicks at the given screen coordinates.',
  parameters: z.object({
    x: z.number(),
    y: z.number(),
    delayMs: z.number().default(100).describe('Delay before clicking in ms'),
  }),
  async execute(input) {
    if (input.delayMs > 0) await page.waitForTimeout(input.delayMs);
    await page.mouse.dblclick(input.x, input.y);
    await page.waitForTimeout(200); // Small delay after double click
    return { doubleClicked: true, at: { x: input.x, y: input.y } };
  },
});

const scrollScreen = tool({
  name: 'scroll_screen',
  description: 'Scrolls the page by the given deltas. Positive y scrolls down, negative y scrolls up.',
  parameters: z.object({
    deltaX: z.number().default(0),
    deltaY: z.number().default(400),
  }),
  async execute(input) {
    await page.mouse.wheel(input.deltaX ?? 0, input.deltaY ?? 400);
    await page.waitForTimeout(300); // Wait for scroll to complete
    return { scrolled: true, deltaX: input.deltaX ?? 0, deltaY: input.deltaY ?? 400 };
  },
});

const sendKeys = tool({
  name: 'send_keys',
  description: 'Types text into the currently focused element. Use after clicking into an input box.',
  parameters: z.object({
    text: z.string().describe(
      'Plain text to type. Use the literal token {ENTER} within the string to press Enter at that point.'
    ),
    delay: z.number().nullable().default(50).describe('Per-character typing delay in ms'),
  }),
  async execute(input) {
    try {
      const parts = input.text.split('{ENTER}');
      for (let i = 0; i < parts.length; i++) {
        if (parts[i]) {
          await page.keyboard.type(parts[i], { delay: input.delay ?? 50 });
        }
        if (i < parts.length - 1) {
          await page.keyboard.press('Enter');
        }
      }
      return { typed: true, text: input.text, length: input.text.length };
    } catch (error) {
      return { typed: false, error: error.message };
    }
  },
});

const waitTool = tool({
  name: 'wait_for',
  description: 'Waits for the given number of milliseconds (useful for UI transitions).',
  parameters: z.object({ 
    ms: z.number().min(100).max(10000).default(500) // Increased minimum wait time
  }),
  async execute(input) {
    await page.waitForTimeout(input.ms);
    return { waitedMs: input.ms };
  },
});

// Added: Tool to clear input fields
const clearInput = tool({
  name: 'clear_input',
  description: 'Clears the currently focused input field.',
  parameters: z.object({}),
  async execute() {
    await page.keyboard.press('Control+a'); // Select all
    await page.keyboard.press('Delete'); // Delete selected text
    return { cleared: true };
  },
});

// Added: Tool to check if element exists at coordinates
const checkElement = tool({
  name: 'check_element',
  description: 'Checks what element is at the given coordinates.',
  parameters: z.object({
    x: z.number(),
    y: z.number(),
  }),
  async execute(input) {
    try {
      const element = await page.elementFromPoint(input.x, input.y);
      if (element) {
        const tagName = await element.evaluate(el => el.tagName);
        const text = await element.evaluate(el => el.textContent?.trim() || '');
        const placeholder = await element.evaluate(el => el.placeholder || '');
        return { 
          found: true, 
          tagName, 
          text: text.substring(0, 100), 
          placeholder,
          coordinates: { x: input.x, y: input.y }
        };
      }
      return { found: false, coordinates: { x: input.x, y: input.y } };
    } catch (error) {
      return { found: false, error: error.message, coordinates: { x: input.x, y: input.y } };
    }
  },
});

// Added: Tool to click by text selector (more reliable)
const clickByText = tool({
  name: 'click_by_text',
  description: 'Clicks on an element containing specific text.',
  parameters: z.object({
    text: z.string().describe('Text content to search for and click'),
    exact: z.boolean().default(false).describe('Whether to match exact text or partial'),
  }),
  async execute(input) {
    try {
      const selector = input.exact 
        ? `text="${input.text}"` 
        : `text=${input.text}`;
      
      await page.click(selector, { timeout: 5000 });
      await page.waitForTimeout(300);
      return { clicked: true, text: input.text, method: 'text_selector' };
    } catch (error) {
      return { clicked: false, error: error.message, text: input.text };
    }
  },
});

// ---- Agent ----
const websiteAutomationAgent = new Agent({
  name: 'WebSite Automation Agent',
  model: `gpt-4o-mini`, // Updated to more capable model
  instructions: `
You are a careful website automation agent controlling a real Chromium browser page.

CRITICAL RULES:
1. You CANNOT see the page unless you call takeScreenshot first
2. ALWAYS take a screenshot before planning any action
3. After EVERY action (click, scroll, type), take another screenshot to verify the result
4. Work in a loop: screenshot -> analyze -> act -> screenshot -> verify

INTERACTION PATTERNS:
- To click elements: Use click_screen with precise coordinates OR use click_by_text for more reliable text-based clicking
- To type in inputs: First click_screen to focus the input, then send_keys
- If you can't find something: scroll_screen and take another screenshot
- For form submission: Look for submit buttons, login buttons, or similar action buttons
- Use check_element to verify what's at specific coordinates before clicking

COORDINATE PRECISION:
- Click near the center of buttons and input fields, not edges
- If an element seems too small, try clicking slightly to the right or below the visible text
- For inputs, click in the middle of the input box area
- Consider using click_by_text for navigation menu items to avoid coordinate issues

ERROR HANDLING:
- If a click doesn't work as expected, try different coordinates nearby
- If typing doesn't appear, the input might not be focused - try clicking it again
- If page doesn't load properly, wait longer and take another screenshot

Always be methodical and verify each step worked before proceeding.
`,
  tools: [
    openBrowser,
    openURL,
    takeScreenShot,
    clickOnScreen,
    doubleClickOnScreen,
    scrollScreen,
    sendKeys,
    waitTool,
    clearInput,
    checkElement,
    clickByText, // Added new tool
  ],
});

async function safeRun(agent, task) {
  let retries = 3;
  while (retries > 0) {
    try {
      return await run(agent, task);
    } catch (err) {
      console.error(`Error occurred: ${err.message}`);
      if (err.code === "rate_limit_exceeded") {
        console.warn("Rate limit hit. Waiting 20s before retry...");
        await new Promise(res => setTimeout(res, 20000)); // Fixed: was 1500ms, now 20s
        retries--;
      } else if (err.message.includes('timeout') || err.message.includes('navigation')) {
        console.warn("Navigation/timeout error. Retrying...");
        await new Promise(res => setTimeout(res, 2000));
        retries--;
      } else {
        throw err; // Don't retry for other errors
      }
    }
  }
  throw new Error("Failed after all retries");
}

// ---- Improved Assignment Prompt ----
const TASK_PROMPT = `
Goal: Automate login/signup process on https://ui.chaicode.com

STEP-BY-STEP PROCESS:
1. First, take a screenshot to see current state
2. Navigate to https://ui.chaicode.com using open_url
3. Take screenshot to see the page layout
4. Look for navigation menu - find "Login" link in sidebar and click it
5. Take screenshot to verify welcome back text is present on the center of the page 
6. Identify form fields:
   - Email input field
   - Password input field  
   - SignIn button
7. Fill the form:
   - Click email input, then type "demo.user@example.com"
   - Click password input, then type "DemoPass!234"
8. Click the submit/register/login button
9. Wait for response and take final screenshot to confirm success

IMPORTANT REMINDERS:
- Take screenshot after EVERY action to verify it worked
- If elements aren't visible, scroll and screenshot again
- Click in the center of input fields and buttons
- Wait appropriately for page loads and form submissions
- Be precise with coordinates based on what you see in screenshots

Credentials to use:
- Email: demo.user@example.com  
- Password: DemoPass!234
`;

// ---- Run and cleanup ----
try {
  console.log('Starting browser automation...');
  const result = await safeRun(websiteAutomationAgent, TASK_PROMPT);
  console.log('\n=== Final Output ===\n', result.finalOutput);
} catch (error) {
  console.error('Automation failed:', error.message);
} finally {
  // Uncomment the line below to auto-close browser when done
  // await browser.close();
  console.log('Automation completed. Browser left open for inspection.');
}
