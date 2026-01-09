/**
 * Mail Agent - 邮件代理模块
 * 支持 Gmail 和 QQ 邮箱的检查
 *
 * 使用方式:
 *   require(['agents/mailAgent'], function(MailAgent) {
 *       var agent = new MailAgent.Agent();
 *       agent.addAccount('gmail', 'your@gmail.com', 'password');
 *       agent.addAccount('qq', 'your@qq.com', 'password');
 *       agent.checkAll();
 *   });
 */
define(['jquery', 'underscore', 'backbone'], function($, _, Backbone) {
    'use strict';

    // ==================== 常量定义 ====================
    var MAIL_PROVIDERS = {
        gmail: {
            name: 'Gmail',
            icon: '📧',
            apiBase: 'https://www.googleapis.com/gmail/v1',
            imapServer: 'imap.gmail.com',
            imapPort: 993,
            smtpServer: 'smtp.gmail.com',
            smtpPort: 587
        },
        qq: {
            name: 'QQ邮箱',
            icon: '📬',
            apiBase: 'https://mail.qq.com',
            imapServer: 'imap.qq.com',
            imapPort: 993,
            smtpServer: 'smtp.qq.com',
            smtpPort: 587
        }
    };

    var CHECK_INTERVAL = 60000; // 默认检查间隔: 1分钟

    // ==================== 邮件模型 ====================

    /**
     * 单封邮件模型
     */
    var Mail = Backbone.Model.extend({
        defaults: {
            id: '',
            from: '',
            to: '',
            subject: '(无主题)',
            body: '',
            date: null,
            isRead: false,
            isStarred: false,
            hasAttachment: false,
            provider: 'gmail'
        },

        initialize: function() {
            if (!this.get('date')) {
                this.set('date', new Date());
            }
        },

        markAsRead: function() {
            this.set('isRead', true);
            this.trigger('mail:read', this);
        },

        toggleStar: function() {
            this.set('isStarred', !this.get('isStarred'));
            this.trigger('mail:starred', this);
        },

        getFormattedDate: function() {
            var date = this.get('date');
            if (date instanceof Date) {
                return date.toLocaleString('zh-CN');
            }
            return new Date(date).toLocaleString('zh-CN');
        },

        getSenderName: function() {
            var from = this.get('from');
            var match = from.match(/^(.+?)\s*</);
            return match ? match[1] : from;
        }
    });

    /**
     * 邮件集合
     */
    var MailCollection = Backbone.Collection.extend({
        model: Mail,

        comparator: function(mail) {
            // 按日期降序排列
            return -new Date(mail.get('date')).getTime();
        },

        getUnreadCount: function() {
            return this.where({ isRead: false }).length;
        },

        getStarredMails: function() {
            return this.where({ isStarred: true });
        },

        filterByProvider: function(provider) {
            return this.where({ provider: provider });
        }
    });

    // ==================== 账户模型 ====================

    /**
     * 邮箱账户模型
     */
    var MailAccount = Backbone.Model.extend({
        defaults: {
            email: '',
            password: '',
            provider: 'gmail',
            isConnected: false,
            lastChecked: null,
            unreadCount: 0,
            errorMessage: ''
        },

        initialize: function() {
            this.mails = new MailCollection();
            this.on('change:isConnected', this.onConnectionChange, this);
        },

        onConnectionChange: function() {
            if (this.get('isConnected')) {
                console.log('[MailAgent] ' + this.get('email') + ' 已连接');
            }
        },

        getProviderInfo: function() {
            return MAIL_PROVIDERS[this.get('provider')] || MAIL_PROVIDERS.gmail;
        },

        getDisplayName: function() {
            var info = this.getProviderInfo();
            return info.icon + ' ' + info.name + ' (' + this.get('email') + ')';
        },

        updateUnreadCount: function() {
            this.set('unreadCount', this.mails.getUnreadCount());
        }
    });

    /**
     * 账户集合
     */
    var AccountCollection = Backbone.Collection.extend({
        model: MailAccount,

        getTotalUnreadCount: function() {
            return this.reduce(function(total, account) {
                return total + account.get('unreadCount');
            }, 0);
        }
    });

    // ==================== 邮件检查服务 ====================

    /**
     * 邮件检查服务
     * 负责与邮件服务器通信
     */
    var MailService = {
        /**
         * 检查指定账户的邮件
         * @param {MailAccount} account - 邮箱账户
         * @returns {Promise}
         */
        checkMails: function(account) {
            var deferred = $.Deferred();
            var provider = account.get('provider');

            console.log('[MailService] 正在检查 ' + account.get('email') + ' ...');

            // 模拟网络请求延迟
            setTimeout(function() {
                try {
                    // 这里是模拟数据，实际使用时需要接入真实的邮件 API
                    var mockMails = MailService._generateMockMails(account);

                    account.mails.reset(mockMails);
                    account.set({
                        isConnected: true,
                        lastChecked: new Date(),
                        errorMessage: ''
                    });
                    account.updateUnreadCount();

                    deferred.resolve(mockMails);
                } catch (error) {
                    account.set({
                        isConnected: false,
                        errorMessage: error.message
                    });
                    deferred.reject(error);
                }
            }, 1000 + Math.random() * 1000);

            return deferred.promise();
        },

        /**
         * 生成模拟邮件数据
         * @private
         */
        _generateMockMails: function(account) {
            var provider = account.get('provider');
            var mails = [];
            var sampleSenders = provider === 'gmail'
                ? ['Google <no-reply@google.com>', 'GitHub <noreply@github.com>', 'Amazon <ship-confirm@amazon.com>']
                : ['腾讯 <noreply@qq.com>', '微信团队 <wechat@qq.com>', 'QQ安全中心 <service@qq.com>'];

            var sampleSubjects = provider === 'gmail'
                ? ['Your weekly digest', 'Security alert', 'Your order has shipped', 'New login detected']
                : ['您的每周摘要', '安全提醒', '您有新的消息', '登录提醒'];

            var count = Math.floor(Math.random() * 5) + 1;

            for (var i = 0; i < count; i++) {
                mails.push({
                    id: provider + '_' + Date.now() + '_' + i,
                    from: sampleSenders[Math.floor(Math.random() * sampleSenders.length)],
                    to: account.get('email'),
                    subject: sampleSubjects[Math.floor(Math.random() * sampleSubjects.length)],
                    body: '这是邮件正文内容...',
                    date: new Date(Date.now() - Math.random() * 86400000 * 7),
                    isRead: Math.random() > 0.5,
                    isStarred: Math.random() > 0.8,
                    hasAttachment: Math.random() > 0.7,
                    provider: provider
                });
            }

            return mails;
        },

        /**
         * 连接到 Gmail (需要 OAuth 2.0)
         * @param {MailAccount} account
         * @returns {Promise}
         */
        connectGmail: function(account) {
            var deferred = $.Deferred();

            // 实际实现需要使用 Google OAuth 2.0
            // 参考: https://developers.google.com/gmail/api/auth/web-server
            console.log('[MailService] Gmail OAuth 连接需要配置 Google API 凭据');

            // 模拟连接
            setTimeout(function() {
                account.set('isConnected', true);
                deferred.resolve();
            }, 500);

            return deferred.promise();
        },

        /**
         * 连接到 QQ 邮箱 (需要授权码)
         * @param {MailAccount} account
         * @returns {Promise}
         */
        connectQQMail: function(account) {
            var deferred = $.Deferred();

            // 实际实现需要使用 QQ 邮箱 IMAP/POP3 协议
            // 用户需要在 QQ 邮箱设置中开启 IMAP 服务并获取授权码
            console.log('[MailService] QQ邮箱连接需要配置 IMAP 授权码');

            // 模拟连接
            setTimeout(function() {
                account.set('isConnected', true);
                deferred.resolve();
            }, 500);

            return deferred.promise();
        }
    };

    // ==================== 视图组件 ====================

    /**
     * 单封邮件视图
     */
    var MailItemView = Backbone.View.extend({
        tagName: 'div',
        className: 'mail-item',

        template: _.template(
            '<div class="mail-item-header">' +
            '  <span class="mail-star <%= isStarred ? "starred" : "" %>">★</span>' +
            '  <span class="mail-from"><%= senderName %></span>' +
            '  <span class="mail-date"><%= formattedDate %></span>' +
            '</div>' +
            '<div class="mail-subject <%= isRead ? "" : "unread" %>">' +
            '  <%= hasAttachment ? "📎 " : "" %><%= subject %>' +
            '</div>'
        ),

        events: {
            'click': 'onMailClick',
            'click .mail-star': 'onStarClick'
        },

        initialize: function() {
            this.listenTo(this.model, 'change', this.render);
            this.listenTo(this.model, 'destroy', this.remove);
        },

        render: function() {
            this.$el.html(this.template({
                senderName: this.model.getSenderName(),
                formattedDate: this.model.getFormattedDate(),
                subject: this.model.get('subject'),
                isRead: this.model.get('isRead'),
                isStarred: this.model.get('isStarred'),
                hasAttachment: this.model.get('hasAttachment')
            }));

            if (!this.model.get('isRead')) {
                this.$el.addClass('unread');
            }

            return this;
        },

        onMailClick: function(e) {
            if (!$(e.target).hasClass('mail-star')) {
                this.model.markAsRead();
                this.trigger('mail:selected', this.model);
            }
        },

        onStarClick: function(e) {
            e.stopPropagation();
            this.model.toggleStar();
        }
    });

    /**
     * 账户邮件列表视图
     */
    var AccountMailsView = Backbone.View.extend({
        tagName: 'div',
        className: 'account-mails',

        template: _.template(
            '<div class="account-header">' +
            '  <span class="account-name"><%= displayName %></span>' +
            '  <span class="account-status <%= isConnected ? "connected" : "disconnected" %>">' +
            '    <%= isConnected ? "已连接" : "未连接" %>' +
            '  </span>' +
            '  <span class="unread-badge" style="<%= unreadCount > 0 ? "" : "display:none" %>">' +
            '    <%= unreadCount %>' +
            '  </span>' +
            '  <button class="btn-refresh">刷新</button>' +
            '</div>' +
            '<div class="mail-list"></div>' +
            '<div class="account-footer">' +
            '  <span class="last-checked">上次检查: <%= lastChecked %></span>' +
            '</div>'
        ),

        events: {
            'click .btn-refresh': 'onRefresh'
        },

        initialize: function() {
            this.listenTo(this.model, 'change', this.render);
            this.listenTo(this.model.mails, 'reset add remove', this.renderMails);
        },

        render: function() {
            var lastChecked = this.model.get('lastChecked');

            this.$el.html(this.template({
                displayName: this.model.getDisplayName(),
                isConnected: this.model.get('isConnected'),
                unreadCount: this.model.get('unreadCount'),
                lastChecked: lastChecked ? new Date(lastChecked).toLocaleTimeString('zh-CN') : '从未'
            }));

            this.renderMails();
            return this;
        },

        renderMails: function() {
            var $mailList = this.$('.mail-list');
            $mailList.empty();

            if (this.model.mails.length === 0) {
                $mailList.html('<div class="no-mails">暂无邮件</div>');
                return;
            }

            this.model.mails.each(function(mail) {
                var view = new MailItemView({ model: mail });
                $mailList.append(view.render().el);
            }, this);
        },

        onRefresh: function() {
            this.trigger('account:refresh', this.model);
        }
    });

    /**
     * Mail Agent 主视图
     */
    var MailAgentView = Backbone.View.extend({
        className: 'mail-agent',

        template: _.template(
            '<div class="mail-agent-header">' +
            '  <h2>📮 Mail Agent</h2>' +
            '  <div class="mail-agent-controls">' +
            '    <button class="btn-check-all">检查所有邮箱</button>' +
            '    <button class="btn-add-account">添加账户</button>' +
            '    <label class="auto-check-label">' +
            '      <input type="checkbox" class="auto-check-toggle"> 自动检查' +
            '    </label>' +
            '  </div>' +
            '</div>' +
            '<div class="mail-agent-summary">' +
            '  <span>共 <strong class="total-unread">0</strong> 封未读邮件</span>' +
            '</div>' +
            '<div class="accounts-container"></div>' +
            '<div class="mail-agent-footer">' +
            '  <span class="status-message"></span>' +
            '</div>'
        ),

        events: {
            'click .btn-check-all': 'onCheckAll',
            'click .btn-add-account': 'onAddAccount',
            'change .auto-check-toggle': 'onAutoCheckToggle'
        },

        initialize: function(options) {
            this.accounts = options.accounts || new AccountCollection();
            this.autoCheckInterval = null;

            this.listenTo(this.accounts, 'add', this.addAccountView);
            this.listenTo(this.accounts, 'remove', this.render);
            this.listenTo(this.accounts, 'change:unreadCount', this.updateSummary);
        },

        render: function() {
            this.$el.html(this.template());

            var $container = this.$('.accounts-container');
            this.accounts.each(function(account) {
                var view = new AccountMailsView({ model: account });
                view.on('account:refresh', this.onRefreshAccount, this);
                $container.append(view.render().el);
            }, this);

            this.updateSummary();
            return this;
        },

        addAccountView: function(account) {
            var view = new AccountMailsView({ model: account });
            view.on('account:refresh', this.onRefreshAccount, this);
            this.$('.accounts-container').append(view.render().el);
        },

        updateSummary: function() {
            var total = this.accounts.getTotalUnreadCount();
            this.$('.total-unread').text(total);

            // 更新页面标题显示未读数
            if (total > 0) {
                document.title = '(' + total + ') Mail Agent - 易趣';
            } else {
                document.title = 'Mail Agent - 易趣';
            }
        },

        setStatus: function(message) {
            this.$('.status-message').text(message);
        },

        onCheckAll: function() {
            this.trigger('agent:checkAll');
        },

        onAddAccount: function() {
            this.trigger('agent:addAccount');
        },

        onRefreshAccount: function(account) {
            this.trigger('agent:refreshAccount', account);
        },

        onAutoCheckToggle: function(e) {
            var enabled = $(e.target).is(':checked');
            this.trigger('agent:autoCheck', enabled);
        }
    });

    // ==================== Mail Agent 控制器 ====================

    /**
     * Mail Agent 主控制器
     */
    var MailAgent = function(options) {
        options = options || {};

        this.accounts = new AccountCollection();
        this.view = new MailAgentView({ accounts: this.accounts });
        this.autoCheckTimer = null;
        this.checkInterval = options.checkInterval || CHECK_INTERVAL;

        this._bindEvents();
    };

    _.extend(MailAgent.prototype, Backbone.Events, {
        /**
         * 绑定事件
         * @private
         */
        _bindEvents: function() {
            this.listenTo(this.view, 'agent:checkAll', this.checkAll);
            this.listenTo(this.view, 'agent:addAccount', this.showAddAccountDialog);
            this.listenTo(this.view, 'agent:refreshAccount', this.checkAccount);
            this.listenTo(this.view, 'agent:autoCheck', this.toggleAutoCheck);
        },

        /**
         * 渲染到指定容器
         * @param {string|jQuery} container - 容器选择器或 jQuery 对象
         */
        render: function(container) {
            $(container).append(this.view.render().el);
            return this;
        },

        /**
         * 添加邮箱账户
         * @param {string} provider - 提供商 ('gmail' | 'qq')
         * @param {string} email - 邮箱地址
         * @param {string} password - 密码或授权码
         */
        addAccount: function(provider, email, password) {
            var account = new MailAccount({
                provider: provider,
                email: email,
                password: password
            });

            this.accounts.add(account);
            console.log('[MailAgent] 已添加账户: ' + account.getDisplayName());

            this.trigger('account:added', account);
            return account;
        },

        /**
         * 移除邮箱账户
         * @param {MailAccount|string} account - 账户模型或邮箱地址
         */
        removeAccount: function(account) {
            if (typeof account === 'string') {
                account = this.accounts.findWhere({ email: account });
            }

            if (account) {
                this.accounts.remove(account);
                console.log('[MailAgent] 已移除账户: ' + account.get('email'));
                this.trigger('account:removed', account);
            }
        },

        /**
         * 检查单个账户的邮件
         * @param {MailAccount} account
         * @returns {Promise}
         */
        checkAccount: function(account) {
            var self = this;

            this.view.setStatus('正在检查 ' + account.get('email') + ' ...');

            return MailService.checkMails(account)
                .done(function(mails) {
                    self.view.setStatus(account.get('email') + ' 检查完成，共 ' + mails.length + ' 封邮件');
                    self.trigger('account:checked', account, mails);
                })
                .fail(function(error) {
                    self.view.setStatus('检查失败: ' + error.message);
                    self.trigger('account:error', account, error);
                });
        },

        /**
         * 检查所有账户的邮件
         * @returns {Promise}
         */
        checkAll: function() {
            var self = this;
            var promises = [];

            this.view.setStatus('正在检查所有邮箱...');

            this.accounts.each(function(account) {
                promises.push(self.checkAccount(account));
            });

            return $.when.apply($, promises)
                .done(function() {
                    self.view.setStatus('所有邮箱检查完成');
                    self.trigger('checkAll:complete');
                })
                .fail(function() {
                    self.view.setStatus('部分邮箱检查失败');
                    self.trigger('checkAll:error');
                });
        },

        /**
         * 切换自动检查
         * @param {boolean} enabled
         */
        toggleAutoCheck: function(enabled) {
            var self = this;

            if (this.autoCheckTimer) {
                clearInterval(this.autoCheckTimer);
                this.autoCheckTimer = null;
            }

            if (enabled) {
                this.autoCheckTimer = setInterval(function() {
                    self.checkAll();
                }, this.checkInterval);

                console.log('[MailAgent] 自动检查已开启，间隔: ' + (this.checkInterval / 1000) + ' 秒');
                this.trigger('autoCheck:enabled');
            } else {
                console.log('[MailAgent] 自动检查已关闭');
                this.trigger('autoCheck:disabled');
            }
        },

        /**
         * 显示添加账户对话框
         */
        showAddAccountDialog: function() {
            // 简单的提示框，实际项目中应使用更好的 UI
            var provider = prompt('选择邮箱类型 (输入 gmail 或 qq):');
            if (!provider || !MAIL_PROVIDERS[provider]) {
                alert('无效的邮箱类型');
                return;
            }

            var email = prompt('请输入邮箱地址:');
            if (!email) return;

            var password = prompt('请输入密码或授权码:');
            if (!password) return;

            this.addAccount(provider, email, password);
        },

        /**
         * 获取所有未读邮件
         * @returns {Array}
         */
        getAllUnreadMails: function() {
            var unread = [];
            this.accounts.each(function(account) {
                var accountUnread = account.mails.where({ isRead: false });
                unread = unread.concat(accountUnread);
            });
            return unread;
        },

        /**
         * 销毁 Agent
         */
        destroy: function() {
            this.toggleAutoCheck(false);
            this.view.remove();
            this.stopListening();
        }
    });

    // ==================== 导出模块 ====================

    return {
        // 模型
        Mail: Mail,
        MailCollection: MailCollection,
        MailAccount: MailAccount,
        AccountCollection: AccountCollection,

        // 服务
        MailService: MailService,

        // 视图
        MailItemView: MailItemView,
        AccountMailsView: AccountMailsView,
        MailAgentView: MailAgentView,

        // 主控制器
        Agent: MailAgent,

        // 常量
        PROVIDERS: MAIL_PROVIDERS,

        // 快捷方法: 创建并初始化 Agent
        create: function(container, options) {
            var agent = new MailAgent(options);
            agent.render(container);
            return agent;
        }
    };
});
