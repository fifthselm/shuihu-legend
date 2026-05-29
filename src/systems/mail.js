// 水浒好汉传 — 邮件收件箱系统
const STORAGE_KEY = "shuihu_mail_v1";
const EXPIRE_DAYS = 30;
const EXPIRE_MS = EXPIRE_DAYS * 24 * 60 * 60 * 1000;

function loadMails() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const mails = JSON.parse(raw);
    const cutoff = Date.now() - EXPIRE_MS;
    return mails.filter(m => m.createdAt > cutoff);
  } catch {
    return [];
  }
}

function saveMails(mails) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(mails));
}

function mailId() {
  return "mail_" + Date.now() + "_" + Math.random().toString(16).slice(2);
}

// 发送邮件（系统调用）
export function sendMail({ type, title, content, attachments } = {}) {
  const mails = loadMails();
  const mail = {
    id: mailId(),
    type: type || "notification",
    title: title || "",
    content: content || "",
    attachments: attachments || [],
    status: "unread",
    createdAt: Date.now(),
  };
  mails.unshift(mail);
  if (mails.length > 50) mails.length = 50;
  saveMails(mails);
  return mail;
}

// 获取所有邮件
export function getMails() {
  cleanExpiredMails();
  return loadMails();
}

// 未读邮件数
export function getUnreadCount() {
  cleanExpiredMails();
  return loadMails().filter(m => m.status === "unread").length;
}

// 标记已读
export function markRead(mailId) {
  const mails = loadMails();
  const mail = mails.find(m => m.id === mailId);
  if (mail && mail.status === "unread") {
    mail.status = "read";
    saveMails(mails);
  }
}

// 领取单封邮件附件
export function claimMail(mailId) {
  const mails = loadMails();
  const mail = mails.find(m => m.id === mailId);
  if (!mail) return null;
  if (mail.status === "claimed") return null;

  // 通知型邮件标记为已处理
  if (mail.type !== "reward" || !mail.attachments.length) {
    mail.status = "claimed";
    saveMails(mails);
    return { mailId: mail.id, mailTitle: mail.title, attachments: [], claimedAt: Date.now() };
  }

  mail.status = "claimed";
  saveMails(mails);
  return {
    mailId: mail.id,
    mailTitle: mail.title,
    attachments: mail.attachments,
    claimedAt: Date.now(),
  };
}

// 一键领取所有附件
export function claimAllMails() {
  const mails = loadMails();
  const allAttachments = [];
  const claimedIds = [];

  for (const mail of mails) {
    if (mail.status === "claimed") continue;
    mail.status = "claimed";
    claimedIds.push(mail.id);
    if (mail.type === "reward" && mail.attachments.length) {
      for (const att of mail.attachments) {
        allAttachments.push(att);
      }
    }
  }

  saveMails(mails);

  // 合并同类附件
  const merged = {};
  for (const att of allAttachments) {
    if (!merged[att.type]) {
      merged[att.type] = { type: att.type, name: att.name, amount: 0 };
    }
    merged[att.type].amount += att.amount;
  }

  return {
    attachments: Object.values(merged),
    claimedCount: claimedIds.length,
    claimedAt: Date.now(),
  };
}

// 清理过期邮件（30天）
export function cleanExpiredMails() {
  const mails = loadMails();
  const cutoff = Date.now() - EXPIRE_MS;
  const valid = mails.filter(m => m.createdAt > cutoff);
  if (valid.length !== mails.length) {
    saveMails(valid);
  }
  return valid;
}

// 格式化时间
export function formatMailTime(ts) {
  const d = new Date(ts);
  const now = new Date();
  const diffMs = now - d;
  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return "刚刚";
  if (diffMin < 60) return diffMin + "分钟前";
  if (diffHour < 24) return diffHour + "小时前";
  if (diffDay < 7) return diffDay + "天前";
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return m + "-" + day;
}

// 附件名称映射
export function getAttachIcon(type) {
  const icons = {
    silver: "🪙", grain: "🌾", heroSoul: "💎", exp: "📖",
    stamina: "⚡", enhanceStone: "🔨", fragmentPack: "🎁", renameCard: "📛",
  };
  return icons[type] || "📦";
}
