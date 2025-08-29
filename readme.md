# 🤖 AI-Powered Browser Automation

An intelligent browser automation script that uses OpenAI's agents framework with Playwright to perform automated login workflows. This project demonstrates how AI agents can interact with web interfaces by taking screenshots, analyzing page content, and executing precise user interactions.

## ✨ Features

- **AI-Driven Decision Making**: Uses GPT-4o-mini to analyze screenshots and make intelligent navigation decisions
- **Visual Feedback Loop**: Agent takes screenshots before and after each action to verify success
- **Robust Error Handling**: Includes retry logic, timeout handling, and fallback mechanisms
- **Flexible Tools**: Comprehensive set of browser automation tools for clicking, typing, scrolling, and form filling
- **Real Browser**: Uses Playwright with Chromium for authentic web interaction

## 🚀 Quick Start

### Prerequisites

```bash
npm install @openai/agents playwright zod dotenv
```

### Environment Setup

Create a `.env` file:
```env
OPENAI_API_KEY=your_openai_api_key_here
```

### Usage

```bash
node browser.js
```

## 🛠️ Available Tools

The agent has access to these automation tools:

| Tool | Purpose |
|------|---------|
| `takeScreenshot` | Capture current page state for AI analysis |
| `openURL` | Navigate to specific URLs with smart waiting |
| `clickOnScreen` | Click at precise coordinates |
| `fillForm` | Intelligently fill email/password forms |
| `submitForm` | Find and click submit buttons |
| `scrollScreen` | Scroll page content |
| `sendKeys` | Type text with Enter key support |
| `getElementInfo` | Analyze page elements and form fields |

## 🎯 Current Demo

The script automates login on [ChaiCode UI Components](https://ui.chaicode.com) by:

1. Taking a screenshot to assess current state
2. Navigating to the login page if needed
3. Analyzing form elements using AI
4. Filling credentials automatically
5. Submitting the form
6. Verifying successful login

## 🔧 Configuration

### Browser Settings
- Viewport: 1280x720 for consistent screenshots
- Headless: false (visual debugging)
- Enhanced compatibility flags for better reliability

### AI Agent Settings
- Model: GPT-4o-mini for cost-effective automation
- Max turns: 10 (prevents infinite loops)
- Visual-first approach: screenshots before every decision

## 🏗️ Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   OpenAI Agent  │───▶│  Playwright API  │───▶│   Chromium      │
│   (GPT-4o-mini) │    │  (Browser Tools) │    │   Browser       │
└─────────────────┘    └──────────────────┘    └─────────────────┘
         ▲                       ▲                       │
         │                       │                       │
         └───── Screenshots ──────┴───────────────────────┘
```

## 🎛️ Customization

### Adding New Tools

```javascript
const customTool = tool({
  name: 'tool_name',
  description: 'What this tool does',
  parameters: z.object({
    param: z.string().describe('Parameter description')
  }),
  async execute(input) {
    // Your automation logic here
    return { success: true };
  },
});
```

### Targeting Different Websites

1. Update the `TASK_PROMPT` with new URL and workflow
2. Modify credentials in the prompt
3. Adjust selectors in `fillForm` and `submitForm` tools if needed

### Changing AI Behavior

Modify the agent's `instructions` to change how it approaches automation tasks:

```javascript
const agent = new Agent({
  name: 'Custom Agent',
  model: 'gpt-4o-mini',
  instructions: `Your custom instructions here...`,
  tools: [...yourTools]
});
```

## 🐛 Troubleshooting

### Common Issues

**"Max turns exceeded"**
- Agent is taking too many steps
- Simplify the task prompt
- Use specialized tools instead of manual coordinates

**"Rate limit exceeded"** 
- OpenAI API limits reached
- Script automatically retries with 20s delay
- Check your API usage

**Elements not found**
- Page may not be fully loaded
- Increase wait times or use `wait_for` tool
- Check if selectors match the actual page structure

**Module warnings**
- Add `"type": "module"` to your `package.json`

### Debug Mode

The script keeps the browser open after completion for manual inspection. Check the final screenshot and browser state to debug issues.

## 📝 License

MIT License - feel free to adapt for your automation needs!

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch
3. Test your changes thoroughly
4. Submit a pull request

## 🔗 Links

- [OpenAI Agents Framework](https://platform.openai.com/docs/agents)
- [Playwright Documentation](https://playwright.dev/)
- [ChaiCode UI Components](https://ui.chaicode.com)

---

*Built with ❤️ for the automation community*
