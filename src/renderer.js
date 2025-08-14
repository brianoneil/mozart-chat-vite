import './index.css';

class MozartChatApp {
  constructor() {
    this.currentTheme = localStorage.getItem('theme') || 'light';
    this.sidebarCollapsed = localStorage.getItem('sidebarCollapsed') === 'true';
    this.init();
  }

  init() {
    this.setupTheme();
    this.setupSidebar();
    this.setupUserSettings();
    this.setupChatInput();
    this.setupEventListeners();
    
    console.log('🎵 Mozart Chat initialized successfully');
  }

  setupTheme() {
    document.documentElement.setAttribute('data-theme', this.currentTheme);
    
    const themeSelect = document.getElementById('theme-select');
    if (themeSelect) {
      themeSelect.value = this.currentTheme;
    }
  }

  setupSidebar() {
    const sidebar = document.getElementById('sidebar');
    if (this.sidebarCollapsed) {
      sidebar.classList.add('collapsed');
    }
  }

  setupUserSettings() {
    const modal = document.getElementById('user-settings-modal');
    const userMenuBtn = document.getElementById('user-menu');
    const closeBtn = document.getElementById('close-user-settings');
    const cancelBtn = document.getElementById('cancel-settings');
    const saveBtn = document.getElementById('save-settings');

    userMenuBtn?.addEventListener('click', () => {
      modal.classList.add('show');
    });

    const closeModal = () => {
      modal.classList.remove('show');
    };

    closeBtn?.addEventListener('click', closeModal);
    cancelBtn?.addEventListener('click', closeModal);

    modal?.addEventListener('click', (e) => {
      if (e.target === modal) {
        closeModal();
      }
    });

    saveBtn?.addEventListener('click', () => {
      this.saveUserSettings();
      closeModal();
    });
  }

  setupChatInput() {
    const chatInput = document.querySelector('.chat-input');
    const sendBtn = document.querySelector('.send-btn');

    if (chatInput && sendBtn) {
      const handleSend = () => {
        const message = chatInput.textContent.trim();
        if (message) {
          console.log('Sending message:', message);
          chatInput.textContent = '';
        }
      };

      sendBtn.addEventListener('click', handleSend);

      chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          handleSend();
        }
      });

      chatInput.addEventListener('input', () => {
        sendBtn.style.opacity = chatInput.textContent.trim() ? '1' : '0.5';
      });
    }
  }

  setupEventListeners() {
    const sidebarToggle = document.getElementById('sidebar-toggle');
    const themeSelect = document.getElementById('theme-select');

    sidebarToggle?.addEventListener('click', () => {
      this.toggleSidebar();
    });

    themeSelect?.addEventListener('change', (e) => {
      this.changeTheme(e.target.value);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const modal = document.querySelector('.modal.show');
        if (modal) {
          modal.classList.remove('show');
        }
      }
    });

    const navLinks = document.querySelectorAll('.nav-link');
    navLinks.forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        
        const viewType = link.getAttribute('data-view');
        const chatId = link.getAttribute('data-chat-id');
        
        document.querySelectorAll('.nav-item').forEach(item => {
          item.classList.remove('active');
        });
        
        link.closest('.nav-item')?.classList.add('active');
        
        if (viewType) {
          this.switchView(viewType, chatId);
        }
      });
    });
  }

  switchView(viewType, chatId = null) {
    // Hide all views
    document.querySelectorAll('.view').forEach(view => {
      view.classList.remove('active');
    });

    // Show the selected view
    const targetView = document.getElementById(`${viewType}-view`);
    if (targetView) {
      targetView.classList.add('active');
    }

    // Handle specific view logic
    switch (viewType) {
      case 'chat':
        this.loadChat(chatId);
        break;
      case 'mcps':
        this.loadMCPs();
        break;
      case 'prompts':
        this.loadPrompts();
        break;
      case 'settings':
        this.loadSettings();
        break;
      default:
        console.warn('Unknown view type:', viewType);
    }
  }

  loadChat(chatId) {
    const chatTitle = document.getElementById('chat-title');
    if (chatId && chatTitle) {
      // In a real app, you'd load the chat data from storage/API
      const chatTitles = {
        '1': 'Creative Writing Tips',
        '2': 'Code Review Discussion',
        '3': 'Project Planning'
      };
      chatTitle.textContent = chatTitles[chatId] || 'New Chat';
    }
  }

  loadMCPs() {
    // Future: Load MCP configurations
    console.log('Loading MCPs view');
  }

  loadPrompts() {
    // Future: Load custom prompts
    console.log('Loading Custom Prompts view');
  }

  loadSettings() {
    // Future: Load settings
    console.log('Loading Settings view');
  }

  toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    sidebar.classList.toggle('collapsed');
    this.sidebarCollapsed = sidebar.classList.contains('collapsed');
    localStorage.setItem('sidebarCollapsed', this.sidebarCollapsed);
  }

  changeTheme(theme) {
    this.currentTheme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }

  saveUserSettings() {
    const userName = document.getElementById('user-name-input')?.value;
    const userEmail = document.getElementById('user-email-input')?.value;
    const theme = document.getElementById('theme-select')?.value;
    const saveConversations = document.getElementById('save-conversations')?.checked;
    const analytics = document.getElementById('analytics')?.checked;

    if (userName) {
      const userNameDisplay = document.querySelector('.user-name');
      if (userNameDisplay) {
        userNameDisplay.textContent = userName;
      }
    }

    if (theme !== this.currentTheme) {
      this.changeTheme(theme);
    }

    localStorage.setItem('userSettings', JSON.stringify({
      name: userName,
      email: userEmail,
      saveConversations,
      analytics
    }));

    console.log('Settings saved:', {
      name: userName,
      email: userEmail,
      theme,
      saveConversations,
      analytics
    });
  }

  loadUserSettings() {
    const settings = localStorage.getItem('userSettings');
    if (settings) {
      const parsed = JSON.parse(settings);
      
      const userNameInput = document.getElementById('user-name-input');
      const userEmailInput = document.getElementById('user-email-input');
      const saveConversationsInput = document.getElementById('save-conversations');
      const analyticsInput = document.getElementById('analytics');

      if (userNameInput && parsed.name) userNameInput.value = parsed.name;
      if (userEmailInput && parsed.email) userEmailInput.value = parsed.email;
      if (saveConversationsInput) saveConversationsInput.checked = parsed.saveConversations ?? true;
      if (analyticsInput) analyticsInput.checked = parsed.analytics ?? true;

      if (parsed.name) {
        const userNameDisplay = document.querySelector('.user-name');
        if (userNameDisplay) {
          userNameDisplay.textContent = parsed.name;
        }
      }
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const app = new MozartChatApp();
  app.loadUserSettings();
});
