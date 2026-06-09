// Client-side state
let username = '';
let currentRoom = 'general';
let socket = null;
let isTyping = false;
let typingTimeout = null;

// DOM Elements
const onboardingOverlay = document.getElementById('onboarding-overlay');
const onboardingForm = document.getElementById('onboarding-form');
const usernameInput = document.getElementById('username-input');
const roomSelect = document.getElementById('room-select');
const appContainer = document.getElementById('app-container');

const connectionStatus = document.getElementById('connection-status');
const channelList = document.getElementById('channel-list');
const userList = document.getElementById('user-list');
const onlineCount = document.getElementById('online-count');
const myAvatar = document.getElementById('my-avatar');
const myUsername = document.getElementById('my-username');
const currentRoomName = document.getElementById('current-room-name');
const roomDescription = document.getElementById('room-description');

const messagesContainer = document.getElementById('messages-container');
const messagesList = document.getElementById('messages-list');
const typingIndicator = document.getElementById('typing-indicator');
const typingText = document.getElementById('typing-text');

const chatForm = document.getElementById('chat-form');
const messageInput = document.getElementById('message-input');
const emojiTrigger = document.getElementById('emoji-trigger');
const toggleThemeBtn = document.getElementById('toggle-theme-btn');
const logoutBtn = document.getElementById('logout-btn');

// Room Description Mapping
const roomDescriptions = {
  'general': 'Default community chat room. Talk about anything!',
  'design-chat': 'Share wireframes, feedback, and UI/UX design trends.',
  'coding-corner': 'Stuck on a bug? Need coding advice? Ask here!',
  'random': 'Off-topic discussions, memes, and fun banter.'
};

// 1. Theme Toggle Logic
toggleThemeBtn.addEventListener('click', () => {
  document.body.classList.toggle('light-theme');
  const icon = toggleThemeBtn.querySelector('i');
  if (document.body.classList.contains('light-theme')) {
    icon.className = 'fa-regular fa-moon';
  } else {
    icon.className = 'fa-regular fa-sun';
  }
});

// 2. Onboarding: Entering username and room
onboardingForm.addEventListener('submit', (e) => {
  e.preventDefault();
  
  username = usernameInput.value.trim();
  currentRoom = roomSelect.value;
  
  if (!username) return;

  // Initialize Socket.IO connection
  initSocketConnection();

  // Update Profile Footer UI
  myUsername.textContent = username;
  myAvatar.textContent = username.slice(0, 2).toUpperCase();
  currentRoomName.textContent = currentRoom;
  roomDescription.textContent = roomDescriptions[currentRoom];

  // Highlight correct room button in sidebar
  document.querySelectorAll('.channel-btn').forEach(btn => {
    if (btn.dataset.room === currentRoom) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });

  // Switch views
  onboardingOverlay.classList.add('hidden');
  appContainer.classList.remove('hidden');

  // Trigger scroll to bottom
  scrollToBottom();
});

// 3. Connect to Socket.IO and register listeners
function initSocketConnection() {
  // Connect to the same host that served the HTML
  socket = io();

  // Connection Successful
  socket.on('connect', () => {
    updateConnectionStatus(true);
    
    // Join chosen room
    socket.emit('join_room', { username, room: currentRoom });
  });

  // Connection Lost
  socket.on('disconnect', () => {
    updateConnectionStatus(false);
  });

  // Listen for Messages
  socket.on('message', (message) => {
    outputMessage(message);
    scrollToBottom();
  });

  // Listen for User List Updates
  socket.on('room_users', ({ room, users }) => {
    if (room === currentRoom) {
      updateUsersSidebar(users);
    }
  });

  // Listen for Typing Status Updates
  socket.on('typing_status', ({ username: typingUser, isTyping: typingState }) => {
    if (typingState) {
      typingText.textContent = `${typingUser} is typing...`;
      typingIndicator.classList.remove('hidden');
    } else {
      typingIndicator.classList.add('hidden');
    }
  });
}

// Update connection status UI
function updateConnectionStatus(isConnected) {
  if (isConnected) {
    connectionStatus.className = 'connection-badge online';
    connectionStatus.querySelector('.badge-text').textContent = 'Connected';
  } else {
    connectionStatus.className = 'connection-badge offline';
    connectionStatus.querySelector('.badge-text').textContent = 'Disconnected';
  }
}

// Render a message block to the container
function outputMessage(message) {
  const messageDiv = document.createElement('div');
  
  if (message.system) {
    messageDiv.className = 'message system-msg';
    messageDiv.innerHTML = `<span>${message.text}</span>`;
  } else {
    const isSelf = message.username === username;
    messageDiv.className = `message ${isSelf ? 'self' : 'other'}`;
    
    messageDiv.innerHTML = `
      <div class="message-meta">
        <span class="msg-username">${isSelf ? 'You' : message.username}</span>
        <span class="msg-time">${message.time}</span>
      </div>
      <div class="msg-bubble">
        ${escapeHTML(message.text)}
      </div>
    `;
  }
  
  messagesList.appendChild(messageDiv);
}

// Update the user list on the left side menu
function updateUsersSidebar(users) {
  onlineCount.textContent = users.length;
  userList.innerHTML = '';
  
  users.forEach(user => {
    const userDiv = document.createElement('div');
    userDiv.className = 'user-item';
    
    // Display initials
    const initial = user.slice(0, 2).toUpperCase();
    
    userDiv.innerHTML = `
      <div class="avatar-small">
        ${initial}
        <div class="status-dot"></div>
      </div>
      <span>${user}</span>
    `;
    userList.appendChild(userDiv);
  });
}

// Room switching event logic
channelList.addEventListener('click', (e) => {
  const btn = e.target.closest('.channel-btn');
  if (!btn) return;
  
  const selectedRoom = btn.dataset.room;
  if (selectedRoom === currentRoom) return;

  // Update UI visual selection
  document.querySelectorAll('.channel-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');

  // Change room state
  currentRoom = selectedRoom;
  currentRoomName.textContent = currentRoom;
  roomDescription.textContent = roomDescriptions[currentRoom];
  messageInput.placeholder = `Type a message to #${currentRoom}...`;

  // Clear current messages list
  messagesList.innerHTML = '';

  // Inform socket server of room change
  socket.emit('join_room', { username, room: currentRoom });
  
  // Reset typing indicator
  socket.emit('typing', { isTyping: false });
  isTyping = false;
  clearTimeout(typingTimeout);
  typingIndicator.classList.add('hidden');
});

// 4. Message Submission
chatForm.addEventListener('submit', (e) => {
  e.preventDefault();

  const text = messageInput.value.trim();
  if (!text) return;

  // Send message to server
  socket.emit('chat_message', { text });

  // Clear input fields and notify typing stopped
  messageInput.value = '';
  messageInput.focus();

  if (isTyping) {
    socket.emit('typing', { isTyping: false });
    isTyping = false;
    clearTimeout(typingTimeout);
  }
});

// 5. Typing Indicator throttle emitting
messageInput.addEventListener('input', () => {
  if (!socket) return;

  if (!isTyping) {
    isTyping = true;
    socket.emit('typing', { isTyping: true });
  }

  // Clear timeout to reset the countdown
  clearTimeout(typingTimeout);

  typingTimeout = setTimeout(() => {
    socket.emit('typing', { isTyping: false });
    isTyping = false;
  }, 2000);
});

// Emoji Trigger utility adding a quick emoji reaction
const emojis = ['🚀', '🔥', '✨', '💻', '🥳', '🙌', '💯', '💡', '💬', '❤️'];
emojiTrigger.addEventListener('click', () => {
  const randomEmoji = emojis[Math.floor(Math.random() * emojis.length)];
  messageInput.value += randomEmoji;
  messageInput.focus();
  
  // Trigger typing event trigger
  messageInput.dispatchEvent(new Event('input'));
});

// Leave / Logout button handler
logoutBtn.addEventListener('click', () => {
  if (confirm('Are you sure you want to leave the workspace?')) {
    // Disconnect socket and reset window location
    if (socket) {
      socket.disconnect();
    }
    window.location.reload();
  }
});

// Helper utilities
function scrollToBottom() {
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function escapeHTML(str) {
  return str.replace(/[&<>'"]/g, 
    tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[tag] || tag)
  );
}
