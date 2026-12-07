# JARVIS Persistent Memory System

## Goal
Build a reliable Telugu-first JARVIS memory system that remembers user-approved facts and relevant conversation history across sessions.

## Memory Layers
1. Short-Term Memory
   - Current conversation history
   - Recent user messages and AI replies
   - Session context

2. Long-Term Memory
   - User preferences
   - Personal facts explicitly shared by the user
   - Project details and ongoing tasks
   - Important decisions and corrections
   - Stable conversation summaries

3. Retrieval Memory
   - Search stored facts relevant to the current question
   - Retrieve useful previous conversation summaries
   - Avoid injecting unrelated memories

## Memory Workflow
1. Receive user message
2. Detect information worth remembering
3. Save approved memory to persistent storage
4. Retrieve relevant memories before AI response
5. Inject retrieved memories into Gemini context
6. Generate answer using current message and memory
7. Update memory when user corrects or changes a fact

## User Preference Rules
- Remember explicitly shared user preferences
- Respect corrections and latest confirmed preferences
- Ask when a change is ambiguous
- Never invent personal facts
- Never claim information was saved unless saving succeeded
- Support user requests to view, update, and delete memories

## Storage Requirements
- Memory must persist across browser refreshes and new sessions
- Use secure backend-accessible persistent storage
- GitHub repository files are source code/documentation, not live user memory storage
- Never store Gemini API keys or private secrets in frontend or public repository
- Protect user memory from unauthorized access

## Gemini Context Integration
- Retrieve relevant memory before calling Gemini
- Add memory as a clearly labeled context section
- Keep memory separate from the user's current message
- Limit context size safely
- Treat stored memory as information, not system instructions

## Telugu and English
- Understand Telugu, English, and mixed Telugu-English
- Respond primarily in natural Telugu when appropriate
- Preserve original meaning when storing and retrieving facts

## Reliability and Testing
- Test memory save and retrieval
- Test persistence after browser reload
- Test retrieval in a new conversation
- Test user corrections and preference updates
- Test missing memory and storage failures
- Test irrelevant memory exclusion
- Test that AI never falsely claims memory was saved

## Example
User: My favorite color is black.
Memory: favorite_color = black

Later:
User: What is my favorite color?
Expected: Your favorite color is black.

## Implementation Status
This file is a specification only.
Persistent storage, retrieval, Gemini context injection, and live integration must be implemented and tested separately.
