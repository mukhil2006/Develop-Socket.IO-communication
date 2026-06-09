const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
  }
});

// Serve static files from the public directory
app.use(express.static(path.join(__dirname, 'public')));

// In-memory user registry: socket.id -> { username, room }
const users = new Map();

// Helper to get all users in a specific room
function getUsersInRoom(room) {
  const list = [];
  users.forEach((user, id) => {
    if (user.room === room) {
      list.push(user.username);
    }
  });
  return list;
}

io.on('connection', (socket) => {
  console.log(`[Socket] User connected: ${socket.id}`);

  // 1. Join Room Event
  socket.on('join_room', ({ username, room }) => {
    const previousRoom = users.get(socket.id)?.room;
    
    // If user was in a different room previously, leave it
    if (previousRoom && previousRoom !== room) {
      socket.leave(previousRoom);
      
      // Notify previous room
      const oldUser = users.get(socket.id);
      if (oldUser) {
        socket.to(previousRoom).emit('message', {
          username: 'System',
          text: `${oldUser.username} has left the room.`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          system: true
        });
        
        // Remove username from old room temporarily to update list
        // Update user's room below
      }
    }

    // Join new room
    socket.join(room);
    users.set(socket.id, { username, room });

    console.log(`[Socket] ${username} joined room: ${room}`);

    // Welcome current user
    socket.emit('message', {
      username: 'System',
      text: `Welcome to the room #${room}, ${username}!`,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      system: true
    });

    // Broadcast to other users in the room
    socket.to(room).emit('message', {
      username: 'System',
      text: `${username} has joined the room.`,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      system: true
    });

    // Send updated user lists
    io.to(room).emit('room_users', {
      room: room,
      users: getUsersInRoom(room)
    });

    if (previousRoom && previousRoom !== room) {
      io.to(previousRoom).emit('room_users', {
        room: previousRoom,
        users: getUsersInRoom(previousRoom)
      });
    }
  });

  // 2. Chat Message Event
  socket.on('chat_message', ({ text }) => {
    const user = users.get(socket.id);
    if (!user) return;

    const messageData = {
      username: user.username,
      text: text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      system: false
    };

    console.log(`[Message] [${user.room}] ${user.username}: ${text}`);
    // Send message to everyone in the room
    io.to(user.room).emit('message', messageData);
  });

  // 3. Typing Indicator Event
  socket.on('typing', ({ isTyping }) => {
    const user = users.get(socket.id);
    if (!user) return;

    socket.to(user.room).emit('typing_status', {
      username: user.username,
      isTyping: isTyping
    });
  });

  // 4. Disconnect Event
  socket.on('disconnect', () => {
    const user = users.get(socket.id);
    if (user) {
      console.log(`[Socket] User disconnected: ${user.username} (${socket.id})`);
      
      // Notify room
      socket.to(user.room).emit('message', {
        username: 'System',
        text: `${user.username} has left the room.`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        system: true
      });

      // Remove user
      users.delete(socket.id);

      // Send updated user list
      io.to(user.room).emit('room_users', {
        room: user.room,
        users: getUsersInRoom(user.room)
      });
    } else {
      console.log(`[Socket] Anonymous connection disconnected: ${socket.id}`);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`=============================================`);
  console.log(`🚀 Socket.IO Server running on port ${PORT}`);
  console.log(`🔗 Click to open: http://localhost:${PORT}`);
  console.log(`=============================================`);
});
