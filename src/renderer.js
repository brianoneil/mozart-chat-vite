import './index.css';
import { marked } from 'marked';

class MozartChatApp {
  constructor() {
    this.currentTheme = localStorage.getItem('theme') || 'light';
    this.sidebarCollapsed = localStorage.getItem('sidebarCollapsed') === 'true';
    this.selectedModel = localStorage.getItem('selectedModel') || null; // Load from localStorage
    this.setupMarkdown();
    this.init();
  }

  setupMarkdown() {
    // Configure marked for better security and formatting
    marked.setOptions({
      breaks: true, // Convert line breaks to <br>
      gfm: true, // GitHub Flavored Markdown
      headerIds: false, // Disable header IDs for security
      mangle: false, // Don't mangle autolinks
      sanitize: false, // We'll handle sanitization ourselves if needed
    });
  }

  init() {
    this.setupTheme();
    this.setupSidebar();
    this.setupUserSettings();
    this.setupChatInput();
    this.setupEventListeners();
    this.renderExistingMarkdown();
    this.loadAvailableModels();
    
    console.log('🎵 Mozart Chat initialized successfully');
  }

  renderExistingMarkdown() {
    // Render markdown for existing content with markdown-content class
    const markdownElements = document.querySelectorAll('.markdown-content');
    markdownElements.forEach(element => {
      const markdownText = element.textContent;
      element.innerHTML = marked.parse(markdownText);
    });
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
    this.currentChatId = null;
    this.isStreaming = false;
    
    const chatInput = document.querySelector('.chat-input');
    const sendBtn = document.querySelector('.send-btn');

    if (chatInput && sendBtn) {
      const handleSend = async () => {
        const message = chatInput.textContent.trim();
        if (message && !this.isStreaming) {
          // Clear input immediately after capturing the message
          chatInput.textContent = '';
          this.updateSendButtonState();
          
          try {
            await this.sendMessage(message);
          } catch (error) {
            console.error('Failed to send message:', error);
            this.displayError('Failed to send message. Please check your API key and try again.');
          }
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
        const hasContent = chatInput.textContent.trim();
        sendBtn.style.opacity = (hasContent && !this.isStreaming) ? '1' : '0.5';
      });
    }

    // Setup streaming listener
    if (window.electronAPI?.chat?.onStreamChunk) {
      window.electronAPI.chat.onStreamChunk((chunk) => {
        this.handleStreamChunk(chunk);
      });
    }
  }

  setupEventListeners() {
    const sidebarToggle = document.getElementById('sidebar-toggle');
    const themeSelect = document.getElementById('theme-select');
    const newChatBtn = document.getElementById('new-chat-btn');

    sidebarToggle?.addEventListener('click', () => {
      this.toggleSidebar();
    });

    themeSelect?.addEventListener('change', (e) => {
      this.changeTheme(e.target.value);
    });

    // New Chat button functionality
    newChatBtn?.addEventListener('click', () => {
      this.startNewChat();
    });

    // Header new chat button functionality
    const headerNewChatBtn = document.getElementById('header-new-chat-btn');
    headerNewChatBtn?.addEventListener('click', () => {
      this.startNewChat();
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
      // Load chat data from storage/API
      this.currentChatId = chatId;
      // TODO: Load actual chat messages and history
      chatTitle.textContent = 'Existing Chat';
    } else {
      // New chat
      this.currentChatId = null;
      if (chatTitle) {
        chatTitle.textContent = 'New Chat';
      }
    }
  }

  startNewChat() {
    // Clear current chat
    this.currentChatId = null;
    
    // Clear chat messages
    const chatMessages = document.querySelector('.chat-messages');
    if (chatMessages) {
      chatMessages.innerHTML = '';
    }
    
    // Update chat title
    const chatTitle = document.getElementById('chat-title');
    if (chatTitle) {
      chatTitle.textContent = 'New Chat';
    }
    
    // Switch to chat view if not already active
    const chatView = document.getElementById('chat-view');
    if (chatView && !chatView.classList.contains('active')) {
      this.switchView('chat');
    }
    
    // Remove active state from sidebar nav items
    document.querySelectorAll('.nav-item').forEach(item => {
      item.classList.remove('active');
    });
    
    // Focus on the chat input
    const chatInput = document.querySelector('.chat-input');
    if (chatInput) {
      chatInput.focus();
    }
    
    console.log('Started new chat');
  }

  async loadMCPs() {
    console.log('Loading MCPs view');
    
    const loadingState = document.getElementById('mcps-loading');
    const emptyState = document.getElementById('mcps-empty');
    const mcpsList = document.getElementById('mcps-list');
    
    // Show loading state
    if (loadingState) loadingState.style.display = 'block';
    if (emptyState) emptyState.style.display = 'none';
    if (mcpsList) mcpsList.style.display = 'none';
    
    try {
      // Load MCPs from backend
      if (window.electronAPI?.mcp?.getAll) {
        const mcps = await window.electronAPI.mcp.getAll();
        
        // Hide loading state
        if (loadingState) loadingState.style.display = 'none';
        
        if (mcps && mcps.length > 0) {
          // Show MCPs list
          if (mcpsList) {
            mcpsList.style.display = 'grid';
            this.renderMCPs(mcps);
          }
          if (emptyState) emptyState.style.display = 'none';
        } else {
          // Show empty state
          if (emptyState) emptyState.style.display = 'block';
          if (mcpsList) mcpsList.style.display = 'none';
        }
      }
    } catch (error) {
      console.error('Failed to load MCPs:', error);
      
      // Hide loading state and show empty state
      if (loadingState) loadingState.style.display = 'none';
      if (emptyState) emptyState.style.display = 'block';
      if (mcpsList) mcpsList.style.display = 'none';
    }
    
    // Setup MCP modal handlers if not already done
    this.setupMCPModal();
    
    // Setup reload button if not already done
    this.setupMCPReloadButton();
    
    // Setup real-time status updates
    this.setupMCPStatusUpdates();
  }

  renderMCPs(mcps) {
    const mcpsList = document.getElementById('mcps-list');
    if (!mcpsList) return;
    
    mcpsList.innerHTML = '';
    
    mcps.forEach(mcp => {
      const mcpCard = document.createElement('div');
      mcpCard.className = 'mcp-card';
      
      // Determine status based on connection and enabled state
      const status = mcp.status;
      let statusClass = 'disabled';
      let statusText = 'Disabled';
      
      if (mcp.enabled) {
        if (status && status.connected) {
          statusClass = 'connected';
          statusText = 'Connected';
        } else {
          statusClass = 'disconnected';
          statusText = status && status.error ? 'Error' : 'Disconnected';
        }
      }
      
      mcpCard.innerHTML = `
        <div class="mcp-card-header">
          <div class="mcp-card-title">
            <h3>${mcp.name}</h3>
            <div class="mcp-card-status ${statusClass}">${statusText}</div>
          </div>
          <div class="mcp-card-actions">
            <button class="btn btn-sm" data-action="edit" data-id="${mcp.id}" title="Edit">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4z"/>
              </svg>
            </button>
            <button class="btn btn-sm btn-danger" data-action="delete" data-id="${mcp.id}" title="Delete">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6m3 0V4c0-1 1-2 2-2h4c0 1 1 2 2v2"/>
              </svg>
            </button>
          </div>
        </div>
        <div class="mcp-card-description">${mcp.description || 'No description provided'}</div>
        <div class="mcp-card-command">
          <code>${mcp.command}</code>
        </div>
        ${status && status.tools && status.tools.length > 0 ? `
          <div class="mcp-card-tools">
            <button class="tools-toggle" data-mcp-id="${mcp.id}">
              <svg class="tools-toggle-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="m6 9 6 6 6-6"/>
              </svg>
              <span>Tools (${status.tools.length})</span>
              <button class="tools-refresh-btn" data-mcp-id="${mcp.id}" title="Refresh Tools">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/>
                  <path d="M21 3v5h-5"/>
                  <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/>
                  <path d="M3 21v-5h5"/>
                </svg>
              </button>
            </button>
            <div class="mcp-tools-list collapsed" data-mcp-id="${mcp.id}">
              ${status.tools.map(tool => `<span class="mcp-tool-tag">${tool}</span>`).join('')}
            </div>
          </div>
        ` : `
          <div class="mcp-card-tools">
            <button class="tools-toggle disabled">
              <svg class="tools-toggle-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="m6 9 6 6 6-6"/>
              </svg>
              <span>No tools available</span>
            </button>
          </div>
        `}
        ${status && status.error ? `
          <div class="mcp-card-error">
            <strong>Error:</strong> ${status.error}
          </div>
        ` : ''}
      `;
      
      mcpsList.appendChild(mcpCard);
    });
    
    // Add event listeners for MCP actions
    mcpsList.querySelectorAll('.btn[data-action]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const action = btn.getAttribute('data-action');
        const id = btn.getAttribute('data-id');
        
        if (action === 'edit') {
          this.editMCP(id);
        } else if (action === 'delete') {
          this.deleteMCP(id);
        }
      });
    });

    // Add event listeners for tools toggle
    mcpsList.querySelectorAll('.tools-toggle').forEach(btn => {
      if (!btn.classList.contains('disabled')) {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const mcpId = btn.getAttribute('data-mcp-id');
          this.toggleMCPTools(mcpId);
        });
      }
    });

    // Add event listeners for tools refresh
    mcpsList.querySelectorAll('.tools-refresh-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const mcpId = btn.getAttribute('data-mcp-id');
        await this.refreshMCPTools(mcpId);
      });
    });
  }

  setupMCPModal() {
    const modal = document.getElementById('mcp-modal');
    const addBtn = document.getElementById('add-mcp-btn');
    const closeBtn = document.getElementById('close-mcp-modal');
    const cancelBtn = document.getElementById('cancel-mcp');
    const testBtn = document.getElementById('test-mcp-btn');
    const form = document.getElementById('mcp-form');
    
    if (!modal || this.mcpModalSetup) return;
    this.mcpModalSetup = true;
    
    const openModal = () => {
      modal.classList.add('show');
      // Clear any previous test results
      const testResult = document.getElementById('mcp-test-result');
      if (testResult) {
        testResult.style.display = 'none';
        testResult.innerHTML = '';
      }
      // Reset server type and hide all config sections
      this.handleServerTypeChange('');
    };
    
    // Handle server type selection
    const serverTypeSelect = document.getElementById('mcp-type');
    if (serverTypeSelect) {
      serverTypeSelect.addEventListener('change', (e) => {
        this.handleServerTypeChange(e.target.value);
      });
    }
    
    const closeModal = () => {
      modal.classList.remove('show');
      form.reset();
      // Clear test results
      const testResult = document.getElementById('mcp-test-result');
      if (testResult) {
        testResult.style.display = 'none';
        testResult.innerHTML = '';
      }
    };
    
    addBtn?.addEventListener('click', openModal);
    closeBtn?.addEventListener('click', closeModal);
    cancelBtn?.addEventListener('click', closeModal);
    
    // Test connection button
    testBtn?.addEventListener('click', async () => {
      await this.testMCPConnection();
    });
    
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) {
        closeModal();
      }
    });
    
    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await this.saveMCP();
      closeModal();
    });
  }

  handleServerTypeChange(serverType) {
    // Hide all config sections first
    const configSections = ['npx-config', 'http-config', 'sse-config', 'command-config'];
    configSections.forEach(sectionId => {
      const section = document.getElementById(sectionId);
      if (section) {
        section.style.display = 'none';
      }
    });

    // Show the selected config section
    if (serverType) {
      const selectedSection = document.getElementById(`${serverType}-config`);
      if (selectedSection) {
        selectedSection.style.display = 'block';
      }
    }

    // Clear any validation errors
    const allInputs = document.querySelectorAll('#mcp-form input, #mcp-form textarea');
    allInputs.forEach(input => {
      input.classList.remove('error');
    });
  }

  getMCPFormData() {
    const name = document.getElementById('mcp-name').value.trim();
    const description = document.getElementById('mcp-description').value.trim();
    const serverType = document.getElementById('mcp-type').value;
    const enabled = document.getElementById('mcp-enabled').checked;
    const env = this.parseEnvVars(document.getElementById('mcp-env').value);

    let mcpData = {
      name,
      description,
      serverType,
      enabled,
      env
    };

    switch (serverType) {
      case 'npx':
        const packageName = document.getElementById('mcp-package').value.trim();
        const packageArgs = document.getElementById('mcp-package-args').value
          .split('\n').filter(arg => arg.trim());
        
        mcpData.command = 'npx';
        // Don't automatically add -y flag as some packages don't support it
        mcpData.args = [packageName, ...packageArgs];
        break;

      case 'http':
        const httpUrl = document.getElementById('mcp-http-url').value.trim();
        const httpHeaders = this.parseHeaders(document.getElementById('mcp-http-headers').value);
        
        mcpData.url = httpUrl;
        mcpData.headers = httpHeaders;
        mcpData.transport = 'http';
        break;

      case 'sse':
        const sseUrl = document.getElementById('mcp-sse-url').value.trim();
        const sseHeaders = this.parseHeaders(document.getElementById('mcp-sse-headers').value);
        
        mcpData.url = sseUrl;
        mcpData.headers = sseHeaders;
        mcpData.transport = 'sse';
        break;

      case 'command':
        const command = document.getElementById('mcp-command').value.trim();
        const args = document.getElementById('mcp-args').value
          .split('\n').filter(arg => arg.trim());
        
        mcpData.command = command;
        mcpData.args = args;
        break;
    }

    return mcpData;
  }

  parseHeaders(headersString) {
    const headers = {};
    headersString.split('\n').forEach(line => {
      const [key, ...valueParts] = line.split(':');
      if (key && key.trim()) {
        headers[key.trim()] = valueParts.join(':').trim();
      }
    });
    return headers;
  }

  async testMCPConnection() {
    const testResult = document.getElementById('mcp-test-result');
    const testBtn = document.getElementById('test-mcp-btn');
    
    if (!testResult || !testBtn) return;
    
    // Show loading state
    testBtn.disabled = true;
    testBtn.textContent = 'Testing...';
    testResult.style.display = 'block';
    testResult.innerHTML = '<div class="loading">Testing connection...</div>';
    
    try {
      // Get form data based on server type
      const mcpData = this.getMCPFormData();
      
      // Validate required fields
      if (!mcpData.name) {
        throw new Error('Name is required');
      }
      
      if (!mcpData.command && !mcpData.url) {
        throw new Error('Server configuration is required');
      }
      
      // Test the connection
      const result = await window.electronAPI.mcp.test(mcpData);
      
      if (result.success) {
        testResult.className = 'test-result success';
        testResult.innerHTML = `
          <div class="test-success">
            <strong>✅ Connection successful!</strong>
            ${result.tools && result.tools.length > 0 ? `
              <div class="test-tools">
                <p>Available tools: ${result.tools.join(', ')}</p>
              </div>
            ` : '<p>No tools found.</p>'}
          </div>
        `;
      } else {
        testResult.className = 'test-result error';
        testResult.innerHTML = `
          <div class="test-error">
            <strong>❌ Connection failed</strong>
            <p>${result.error || 'Unknown error'}</p>
          </div>
        `;
      }
    } catch (error) {
      testResult.className = 'test-result error';
      testResult.innerHTML = `
        <div class="test-error">
          <strong>❌ Test failed</strong>
          <p>${error.message}</p>
        </div>
      `;
    } finally {
      // Reset button state
      testBtn.disabled = false;
      testBtn.textContent = 'Test Connection';
    }
  }

  async editMCP(id) {
    // TODO: Implement edit MCP functionality
    console.log('Edit MCP:', id);
  }

  async deleteMCP(id) {
    if (confirm('Are you sure you want to delete this MCP?')) {
      try {
        await window.electronAPI.mcp.delete(id);
        this.loadMCPs(); // Reload the list
      } catch (error) {
        console.error('Failed to delete MCP:', error);
      }
    }
  }

  async saveMCP() {
    const form = document.getElementById('mcp-form');
    const saveBtn = document.getElementById('save-mcp');
    
    // Get form data based on server type
    const mcpData = this.getMCPFormData();
    
    // Validate required fields
    if (!mcpData.name) {
      alert('Name is required.');
      return;
    }
    
    if (!mcpData.serverType) {
      alert('Server type is required.');
      return;
    }
    
    if (!mcpData.command && !mcpData.url) {
      alert('Server configuration is required.');
      return;
    }
    
    // Show loading state
    const originalText = saveBtn.textContent;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';
    
    try {
      console.log('Saving MCP:', mcpData);
      const result = await window.electronAPI.mcp.add(mcpData);
      console.log('MCP saved successfully:', result);
      
      // Show success message briefly
      saveBtn.textContent = 'Saved!';
      setTimeout(() => {
        saveBtn.textContent = originalText;
      }, 1000);
      
      // Reload the list
      await this.loadMCPs();
    } catch (error) {
      console.error('Failed to save MCP:', error);
      alert(`Failed to save MCP: ${error.message}`);
    } finally {
      saveBtn.disabled = false;
      if (saveBtn.textContent === 'Saving...') {
        saveBtn.textContent = originalText;
      }
    }
  }
  
  parseEnvVars(envString) {
    const env = {};
    envString.split('\n').forEach(line => {
      const [key, ...valueParts] = line.split('=');
      if (key && key.trim()) {
        env[key.trim()] = valueParts.join('=').trim();
      }
    });
    return env;
  }

  setupMCPReloadButton() {
    const reloadBtn = document.getElementById('reload-mcps-btn');
    if (!reloadBtn || reloadBtn.hasAttribute('data-listener-added')) return;
    
    reloadBtn.addEventListener('click', async () => {
      const originalText = reloadBtn.textContent;
      reloadBtn.disabled = true;
      reloadBtn.textContent = 'Reloading...';
      
      try {
        // Reload MCPs in backend (this will trigger sequential tool discovery)
        await window.electronAPI.mcp.reload();
        
        // Show "Discovering tools..." state 
        reloadBtn.textContent = 'Discovering tools...';
        
        // Load initial state (will show connected but no tools yet)
        await this.loadMCPs();
        
        // Set a timeout to re-enable the button after reasonable discovery time
        // The tools will appear via real-time status updates as they're discovered
        setTimeout(() => {
          reloadBtn.textContent = originalText;
          reloadBtn.disabled = false;
        }, 10000); // 10 seconds should cover discovery for most MCPs
        
      } catch (error) {
        console.error('Failed to reload MCPs:', error);
        reloadBtn.disabled = false;
        reloadBtn.textContent = originalText;
      }
    });
    
    reloadBtn.setAttribute('data-listener-added', 'true');
  }

  setupMCPStatusUpdates() {
    if (window.electronAPI?.mcp?.onStatusUpdate) {
      window.electronAPI.mcp.onStatusUpdate((status) => {
        console.log('Received MCP status update:', status);
        // Update the specific MCP in the UI
        this.updateMCPStatusInUI(status);
      });
    }
  }

  updateMCPStatusInUI(status) {
    // Find the MCP card for this status update
    const mcpCard = document.querySelector(`[data-mcp-id="${status.id}"]`);
    if (!mcpCard) {
      console.log('No MCP card found for status update:', status.id);
      return;
    }

    // If this status update includes tools, update the tools section
    if (status.tools && status.tools.length > 0) {
      console.log(`Updating UI with ${status.tools.length} tools for MCP ${status.id}`);
      
      // Find or create the tools section
      let toolsSection = mcpCard.closest('.mcp-card')?.querySelector('.mcp-card-tools');
      if (toolsSection) {
        // Update existing tools section
        const toggleBtn = toolsSection.querySelector('.tools-toggle');
        const toolsList = toolsSection.querySelector('.mcp-tools-list');
        
        if (toggleBtn) {
          const span = toggleBtn.querySelector('span');
          if (span) {
            span.textContent = `Tools (${status.tools.length})`;
          }
          toggleBtn.classList.remove('disabled');
        }
        
        if (toolsList) {
          toolsList.innerHTML = status.tools.map(tool => `<span class="mcp-tool-tag">${tool}</span>`).join('');
        }
      } else {
        // Reload the entire MCP list if we can't find the tools section
        console.log('Tools section not found, reloading MCP list');
        this.loadMCPs();
      }
    }
  }

  toggleMCPTools(mcpId) {
    const toolsList = document.querySelector(`.mcp-tools-list[data-mcp-id="${mcpId}"]`);
    const toggleBtn = document.querySelector(`.tools-toggle[data-mcp-id="${mcpId}"]`);
    const toggleIcon = toggleBtn?.querySelector('.tools-toggle-icon');
    
    if (!toolsList || !toggleBtn) return;
    
    if (toolsList.classList.contains('collapsed')) {
      toolsList.classList.remove('collapsed');
      toggleIcon?.style.setProperty('transform', 'rotate(180deg)');
    } else {
      toolsList.classList.add('collapsed');
      toggleIcon?.style.setProperty('transform', 'rotate(0deg)');
    }
  }

  async refreshMCPTools(mcpId) {
    const refreshBtn = document.querySelector(`.tools-refresh-btn[data-mcp-id="${mcpId}"]`);
    const originalHtml = refreshBtn?.innerHTML;
    
    if (!refreshBtn) return;
    
    // Show loading state
    refreshBtn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="animation: spin 1s linear infinite;">
        <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/>
        <path d="M21 3v5h-5"/>
        <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/>
        <path d="M3 21v-5h5"/>
      </svg>
    `;
    refreshBtn.disabled = true;
    
    try {
      const tools = await window.electronAPI.mcp.refreshTools(mcpId);
      
      // Update the tools list
      const toolsList = document.querySelector(`.mcp-tools-list[data-mcp-id="${mcpId}"]`);
      const toggleBtn = document.querySelector(`.tools-toggle[data-mcp-id="${mcpId}"]`);
      
      if (toolsList && tools && tools.length > 0) {
        toolsList.innerHTML = tools.map(tool => `<span class="mcp-tool-tag">${tool}</span>`).join('');
        
        // Update the count in the toggle button
        if (toggleBtn) {
          const span = toggleBtn.querySelector('span');
          if (span) {
            span.textContent = `Tools (${tools.length})`;
          }
        }
      }
      
      console.log('Refreshed tools for MCP:', mcpId, tools);
    } catch (error) {
      console.error('Failed to refresh MCP tools:', error);
    } finally {
      // Reset button state
      refreshBtn.disabled = false;
      refreshBtn.innerHTML = originalHtml;
    }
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

  async saveUserSettings() {
    const userName = document.getElementById('user-name-input')?.value;
    const userEmail = document.getElementById('user-email-input')?.value;
    const theme = document.getElementById('theme-select')?.value;
    const saveConversations = document.getElementById('save-conversations')?.checked;
    const analytics = document.getElementById('analytics')?.checked;
    const litellmKey = document.getElementById('litellm-key')?.value;
    const llmBaseUrl = document.getElementById('llm-base-url')?.value;

    if (userName) {
      const userNameDisplay = document.querySelector('.user-name');
      if (userNameDisplay) {
        userNameDisplay.textContent = userName;
      }
    }

    if (theme !== this.currentTheme) {
      this.changeTheme(theme);
    }

    // Save user preferences to localStorage
    localStorage.setItem('userSettings', JSON.stringify({
      name: userName,
      email: userEmail,
      saveConversations,
      analytics
    }));

    // Save API configuration via IPC if API key is provided
    if (litellmKey || llmBaseUrl) {
      try {
        await window.electronAPI?.chat?.updateUserKeys({
          litellm: litellmKey,
          baseUrl: llmBaseUrl
        });
      } catch (error) {
        console.error('Failed to save API keys:', error);
      }
    }

    console.log('Settings saved:', {
      name: userName,
      email: userEmail,
      theme,
      saveConversations,
      analytics,
      hasApiKey: !!litellmKey,
      hasBaseUrl: !!llmBaseUrl
    });
  }

  async loadUserSettings() {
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

    // Load API keys via IPC
    try {
      const apiKeys = await window.electronAPI?.chat?.getUserKeys();
      if (apiKeys) {
        const litellmKeyInput = document.getElementById('litellm-key');
        const llmBaseUrlInput = document.getElementById('llm-base-url');
        
        if (litellmKeyInput && apiKeys.litellm) {
          litellmKeyInput.value = apiKeys.litellm;
        }
        if (llmBaseUrlInput && apiKeys.baseUrl) {
          llmBaseUrlInput.value = apiKeys.baseUrl;
        }
      }
    } catch (error) {
      console.error('Failed to load API keys:', error);
    }
  }

  async sendMessage(message) {
    try {
      // Get or create a chat
      if (!this.currentChatId) {
        const userKeys = await window.electronAPI.chat.getUserKeys();
        if (!userKeys?.litellm) {
          throw new Error('No LiteLLM API key configured. Please set your API key in User Settings.');
        }

        // Create new chat with selected model
        const selectedModel = this.getSelectedModel();
        const chat = await window.electronAPI.chat.create({
          title: 'New Chat',
          model: selectedModel
        });
        this.currentChatId = chat.id;
        
        // Update chat title in UI
        const chatTitle = document.getElementById('chat-title');
        if (chatTitle) {
          chatTitle.textContent = chat.title;
        }
      }

      // Display user message immediately
      this.displayMessage('user', message);

      // Prepare streaming response container
      const assistantMessageElement = this.displayMessage('assistant', '', true);

      // Start streaming
      this.isStreaming = true;
      this.updateSendButtonState();

      const userKeys = await window.electronAPI.chat.getUserKeys();
      await window.electronAPI.chat.sendMessage({
        chatId: this.currentChatId,
        content: message,
        apiKey: userKeys.litellm
      });

    } catch (error) {
      this.isStreaming = false;
      this.updateSendButtonState();
      throw error;
    }
  }

  displayMessage(role, content, isStreaming = false) {
    const chatMessages = document.querySelector('.chat-messages');
    if (!chatMessages) {
      console.error('❌ Chat messages container not found! Selector: .chat-messages');
      return null;
    }
    
    console.log('✅ Chat messages container found:', chatMessages);

    const messageElement = document.createElement('div');
    messageElement.className = `message ${role}-message`;
    
    if (isStreaming) {
      messageElement.className += ' streaming';
    }

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    
    if (role === 'user') {
      avatar.innerHTML = `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
          <circle cx="12" cy="7" r="4"/>
        </svg>`;
    } else {
      avatar.innerHTML = `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="3"/>
          <path d="M12 1v6m0 6v6"/>
          <path d="m9 9 3 3 3-3"/>
        </svg>`;
    }

    const messageContent = document.createElement('div');
    messageContent.className = 'message-content';
    
    // Render markdown for assistant messages, plain text for user messages
    if (role === 'assistant' && content) {
      messageContent.innerHTML = marked.parse(content);
    } else {
      messageContent.textContent = content;
    }

    messageElement.appendChild(avatar);
    messageElement.appendChild(messageContent);
    chatMessages.appendChild(messageElement);

    console.log('💬 Message added to chat:', { role, contentLength: content.length, isStreaming });
    console.log('🎯 Chat container info:', {
      messagesCount: chatMessages.children.length,
      containerHeight: chatMessages.clientHeight,
      scrollHeight: chatMessages.scrollHeight,
      scrollTop: chatMessages.scrollTop
    });

    // Force scroll to bottom for new messages - use the parent container that has overflow
    const scrollContainer = chatMessages.parentElement; // .chat-container
    console.log('🎯 Scroll container info:', {
      hasParent: !!scrollContainer,
      parentClass: scrollContainer?.className,
      parentOverflow: scrollContainer ? getComputedStyle(scrollContainer).overflowY : 'n/a'
    });
    this.smartScrollToBottom(scrollContainer, true);

    return messageContent;
  }

  displayError(message) {
    const chatMessages = document.querySelector('.chat-messages');
    if (!chatMessages) return;

    const errorElement = document.createElement('div');
    errorElement.className = 'message error-message';
    errorElement.innerHTML = `
      <div class="message-avatar">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10"/>
          <line x1="12" y1="8" x2="12" y2="12"/>
          <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
      </div>
      <div class="message-content">${message}</div>
    `;
    
    chatMessages.appendChild(errorElement);
    const scrollContainer = chatMessages.parentElement; // .chat-container
    this.smartScrollToBottom(scrollContainer, true);
  }

  handleStreamChunk(chunk) {
    const streamingMessage = document.querySelector('.message.streaming .message-content');
    if (!streamingMessage) return;

    switch (chunk.type) {
      case 'token':
        // For streaming, we'll accumulate the content and re-render markdown
        if (!streamingMessage.rawContent) {
          streamingMessage.rawContent = '';
        }
        streamingMessage.rawContent += chunk.content;
        
        // Check if the message is from an assistant to render markdown
        const messageElement = streamingMessage.closest('.message');
        if (messageElement?.classList.contains('assistant-message')) {
          streamingMessage.innerHTML = marked.parse(streamingMessage.rawContent);
        } else {
          streamingMessage.textContent = streamingMessage.rawContent;
        }
        break;
      case 'done':
        // Clean up raw content storage and finalize
        delete streamingMessage.rawContent;
        streamingMessage.parentElement.classList.remove('streaming');
        this.isStreaming = false;
        this.updateSendButtonState();
        
        console.log('✅ Stream completed - forcing final scroll');
        // Force a final scroll after removing streaming class with a small delay
        // to ensure DOM layout has updated
        setTimeout(() => {
          const chatMessages = document.querySelector('.chat-messages');
          if (chatMessages) {
            const scrollContainer = chatMessages.parentElement;
            this.smartScrollToBottom(scrollContainer, true);
          }
        }, 50);
        break;
      case 'error':
        delete streamingMessage.rawContent;
        streamingMessage.parentElement.classList.remove('streaming');
        streamingMessage.innerHTML = `<span style="color: var(--error-color);">Error: ${chunk.error}</span>`;
        this.isStreaming = false;
        this.updateSendButtonState();
        
        console.log('❌ Stream error - forcing final scroll');
        // Force a final scroll after error with a small delay
        setTimeout(() => {
          const chatMessages = document.querySelector('.chat-messages');
          if (chatMessages) {
            const scrollContainer = chatMessages.parentElement;
            this.smartScrollToBottom(scrollContainer, true);
          }
        }, 50);
        break;
    }

    // Smart auto-scroll during streaming
    const chatMessages = document.querySelector('.chat-messages');
    if (chatMessages) {
      const scrollContainer = chatMessages.parentElement; // .chat-container
      if (scrollContainer) {
        // Use more responsive scrolling during streaming - check if user is at bottom
        const scrollThreshold = 150;
        const currentScroll = scrollContainer.scrollTop;
        const maxScroll = scrollContainer.scrollHeight - scrollContainer.clientHeight;
        const distanceFromBottom = maxScroll - currentScroll;
        
        // If user is near bottom, force scroll to keep up with streaming
        if (distanceFromBottom <= scrollThreshold) {
          this.smartScrollToBottom(scrollContainer, true);
        }
      }
    }
  }

  updateSendButtonState() {
    const sendBtn = document.querySelector('.send-btn');
    const chatInput = document.querySelector('.chat-input');
    if (sendBtn && chatInput) {
      const hasContent = chatInput.textContent.trim();
      sendBtn.style.opacity = (hasContent && !this.isStreaming) ? '1' : '0.5';
    }
  }

  async loadAvailableModels() {
    try {
      const modelSelect = document.getElementById('model-select');
      if (!modelSelect) return;

      // Set loading state
      modelSelect.innerHTML = '<option value="" disabled selected>Loading models...</option>';

      // Fetch available models
      const models = await window.electronAPI.chat.getModels();
      
      // Clear options and populate with models
      modelSelect.innerHTML = '';
      
      if (models && models.length > 0) {
        models.forEach(model => {
          const option = document.createElement('option');
          option.value = model;
          option.textContent = model;
          modelSelect.appendChild(option);
        });
        
        // Load last selected model from localStorage or use first model as default
        const lastSelectedModel = localStorage.getItem('selectedModel');
        if (lastSelectedModel && models.includes(lastSelectedModel)) {
          this.selectedModel = lastSelectedModel;
          modelSelect.value = lastSelectedModel;
          console.log('Restored last selected model:', this.selectedModel);
        } else {
          this.selectedModel = models[0];
          modelSelect.value = models[0];
          console.log('Using default first model:', this.selectedModel);
        }
        
        console.log('Loaded models:', models);
      } else {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = 'No models available';
        option.disabled = true;
        modelSelect.appendChild(option);
      }

      // Add change event listener to save selection (only if not already added)
      if (!modelSelect.hasAttribute('data-listener-added')) {
        modelSelect.addEventListener('change', (e) => {
          this.selectedModel = e.target.value;
          localStorage.setItem('selectedModel', this.selectedModel);
          console.log('Selected model changed to:', this.selectedModel, '(saved to localStorage)');
        });
        modelSelect.setAttribute('data-listener-added', 'true');
      }

    } catch (error) {
      console.error('Failed to load available models:', error);
      
      const modelSelect = document.getElementById('model-select');
      if (modelSelect) {
        modelSelect.innerHTML = '<option value="" disabled selected>Error loading models</option>';
      }
    }
  }

  getSelectedModel() {
    // Try instance variable first, then localStorage, then fallback
    return this.selectedModel || localStorage.getItem('selectedModel') || 'gpt-3.5-turbo';
  }

  smartScrollToBottom(scrollContainer, forceScroll = false) {
    if (!scrollContainer) {
      console.log('❌ smartScrollToBottom: scrollContainer is null/undefined');
      return;
    }

    console.log('🔄 smartScrollToBottom called:', { 
      forceScroll, 
      containerClass: scrollContainer.className,
      containerTag: scrollContainer.tagName 
    });

    // Use requestAnimationFrame to ensure DOM has updated
    requestAnimationFrame(() => {
      const scrollThreshold = 100; // pixels from bottom to consider "at bottom"
      const currentScroll = scrollContainer.scrollTop;
      const maxScroll = scrollContainer.scrollHeight - scrollContainer.clientHeight;
      const distanceFromBottom = maxScroll - currentScroll;

      console.log('📊 Scroll metrics:', {
        currentScroll,
        maxScroll,
        scrollHeight: scrollContainer.scrollHeight,
        clientHeight: scrollContainer.clientHeight,
        distanceFromBottom,
        scrollThreshold
      });

      // Auto-scroll if user is near the bottom, first message, or forced
      const shouldScroll = forceScroll || distanceFromBottom <= scrollThreshold || maxScroll <= 0;

      console.log('🤔 Should scroll?', {
        shouldScroll,
        reasons: {
          forceScroll,
          nearBottom: distanceFromBottom <= scrollThreshold,
          firstMessage: maxScroll <= 0
        }
      });

      if (shouldScroll) {
        console.log('⬇️ Scrolling to bottom...');
        const beforeScroll = scrollContainer.scrollTop;
        scrollContainer.scrollTop = scrollContainer.scrollHeight;
        const afterScroll = scrollContainer.scrollTop;
        
        console.log('📍 Scroll result:', {
          beforeScroll,
          afterScroll,
          targetHeight: scrollContainer.scrollHeight,
          scrollChanged: beforeScroll !== afterScroll
        });
      } else {
        console.log('🚫 Not scrolling - user not near bottom');
      }
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const app = new MozartChatApp();
  app.loadUserSettings();
});
