const { createSign, createVerify, createDecipheriv, randomBytes } = require("crypto");
const { readFileSync, existsSync } = require("fs");

function readEnvString(env, key, fallback = "") {
  return String(env?.[key] ?? fallback).trim();
}

function readPem(env, rawKey, pathKey) {
  const inline = readEnvString(env, rawKey, "");
  if (inline) return inline.replace(/\\n/g, "\n");
  const filePath = readEnvString(env, pathKey, "");
  if (filePath && existsSync(filePath)) {
    return readFileSync(filePath, "utf8");
  }
  return "";
}

function nowIso(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function buildQuery(params) {
  return Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join("&");
}

function toCnyAmount(amountCents) {
  return (Number(amountCents || 0) / 100).toFixed(2);
}

function normalizeProviderStatus(provider, status) {
  const normalized = String(status || "").trim().toUpperCase();
  if (!normalized) return "";
  if (provider === "alipay_h5") {
    if (normalized === "TRADE_SUCCESS" || normalized === "TRADE_FINISHED") return "SUCCESS";
    if (normalized === "WAIT_BUYER_PAY") return "PENDING";
    if (normalized === "TRADE_CLOSED") return "CLOSED";
  }
  return normalized;
}

function signRsaSha256(content, privateKey) {
  const sign = createSign("RSA-SHA256");
  sign.update(content);
  sign.end();
  return sign.sign(privateKey, "base64");
}

function verifyRsaSha256(content, signature, publicKey) {
  const verify = createVerify("RSA-SHA256");
  verify.update(content);
  verify.end();
  return verify.verify(publicKey, signature, "base64");
}

function getRawBody(req) {
  if (typeof req.rawBody === "string") return req.rawBody;
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody.toString("utf8");
  return "";
}

function createWeChatConfig({ env, publicOrigin }) {
  const mchId = readEnvString(env, "PAY_WECHAT_MCH_ID", "");
  const appId = readEnvString(env, "PAY_WECHAT_APP_ID", "");
  const serialNo = readEnvString(env, "PAY_WECHAT_SERIAL_NO", "");
  const notifyUrl = readEnvString(env, "PAY_WECHAT_NOTIFY_URL", `${publicOrigin}/api/pay/wechat/notify`);
  const privateKey = readPem(env, "PAY_WECHAT_PRIVATE_KEY", "PAY_WECHAT_PRIVATE_KEY_PATH");
  const platformPublicKey = readPem(env, "PAY_WECHAT_PLATFORM_PUBLIC_KEY", "PAY_WECHAT_PLATFORM_PUBLIC_KEY_PATH");
  const apiV3Key = readEnvString(env, "PAY_WECHAT_API_V3_KEY", "");
  return {
    enabled: !!(mchId && appId && serialNo && privateKey && notifyUrl),
    mchId,
    appId,
    serialNo,
    notifyUrl,
    privateKey,
    platformPublicKey,
    apiV3Key,
    gateway: readEnvString(env, "PAY_WECHAT_GATEWAY", "https://api.mch.weixin.qq.com"),
  };
}

function createAlipayConfig({ env, publicOrigin }) {
  const appId = readEnvString(env, "PAY_ALIPAY_APP_ID", "");
  const gateway = readEnvString(env, "PAY_ALIPAY_GATEWAY", "https://openapi.alipay.com/gateway.do");
  const notifyUrl = readEnvString(env, "PAY_ALIPAY_NOTIFY_URL", `${publicOrigin}/api/pay/alipay/notify`);
  return {
    enabled: !!(appId && notifyUrl),
    appId,
    gateway,
    notifyUrl,
    returnUrl: readEnvString(env, "PAY_ALIPAY_RETURN_URL", ""),
    privateKey: readPem(env, "PAY_ALIPAY_PRIVATE_KEY", "PAY_ALIPAY_PRIVATE_KEY_PATH"),
    publicKey: readPem(env, "PAY_ALIPAY_PUBLIC_KEY", "PAY_ALIPAY_PUBLIC_KEY_PATH"),
    charset: readEnvString(env, "PAY_ALIPAY_CHARSET", "utf-8"),
    signType: readEnvString(env, "PAY_ALIPAY_SIGN_TYPE", "RSA2"),
  };
}

function createProviderManager({ env = process.env, publicOrigin = "" } = {}) {
  const wechat = createWeChatConfig({ env, publicOrigin });
  const alipay = createAlipayConfig({ env, publicOrigin });

  function summary() {
    return {
      wechat: {
        enabled: wechat.enabled,
        mchId: wechat.mchId,
        appId: wechat.appId,
        notifyUrl: wechat.notifyUrl,
      },
      alipay: {
        enabled: alipay.enabled,
        appId: alipay.appId,
        notifyUrl: alipay.notifyUrl,
        gateway: alipay.gateway,
      },
    };
  }

  async function createWeChatOrder({ order, description, clientIp, returnUrl }) {
    if (!wechat.enabled) {
      throw new Error("wechat_h5 is not configured");
    }
    const path = "/v3/pay/transactions/h5";
    const payload = {
      appid: wechat.appId,
      mchid: wechat.mchId,
      description,
      out_trade_no: order.orderId,
      notify_url: wechat.notifyUrl,
      amount: {
        total: Number(order.amountCents || 0),
        currency: order.currency || "CNY",
      },
      scene_info: {
        payer_client_ip: clientIp || "127.0.0.1",
        h5_info: {
          type: "Wap",
        },
      },
    };
    const body = JSON.stringify(payload);
    const nonce = randomBytes(16).toString("hex");
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const message = `POST\n${path}\n${timestamp}\n${nonce}\n${body}\n`;
    const signature = signRsaSha256(message, wechat.privateKey);
    const authorization = `WECHATPAY2-SHA256-RSA2048 mchid="${wechat.mchId}",nonce_str="${nonce}",signature="${signature}",timestamp="${timestamp}",serial_no="${wechat.serialNo}"`;
    const response = await fetch(`${wechat.gateway}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        authorization,
      },
      body,
    });
    const raw = await response.text();
    const json = raw ? JSON.parse(raw) : {};
    if (!response.ok) {
      const error = new Error(json.message || `wechat create order failed: ${response.status}`);
      error.status = response.status;
      error.data = json;
      throw error;
    }
    let payUrl = json.h5_url || "";
    if (payUrl && returnUrl) {
      const separator = payUrl.includes("?") ? "&" : "?";
      payUrl = `${payUrl}${separator}redirect_url=${encodeURIComponent(returnUrl)}`;
    }
    return {
      payUrl,
      providerPayload: json,
    };
  }

  function buildAlipaySignContent(params) {
    return Object.keys(params)
      .sort()
      .filter((key) => params[key] !== undefined && params[key] !== null && params[key] !== "")
      .map((key) => `${key}=${params[key]}`)
      .join("&");
  }

  async function createAlipayOrder({ order, description, returnUrl }) {
    if (!alipay.enabled || !alipay.privateKey) {
      throw new Error("alipay_h5 is not configured");
    }
    const params = {
      app_id: alipay.appId,
      method: "alipay.trade.wap.pay",
      format: "JSON",
      charset: alipay.charset,
      sign_type: alipay.signType,
      timestamp: nowIso(),
      version: "1.0",
      notify_url: alipay.notifyUrl,
      return_url: returnUrl || alipay.returnUrl || undefined,
      biz_content: JSON.stringify({
        out_trade_no: order.orderId,
        total_amount: toCnyAmount(order.amountCents),
        subject: description,
        product_code: "QUICK_WAP_WAY",
      }),
    };
    const signContent = buildAlipaySignContent(params);
    params.sign = signRsaSha256(signContent, alipay.privateKey);
    return {
      payUrl: `${alipay.gateway}?${buildQuery(params)}`,
      providerPayload: params,
    };
  }

  async function queryWeChatOrder({ order }) {
    const path = `/v3/pay/transactions/out-trade-no/${encodeURIComponent(order.orderId)}?mchid=${encodeURIComponent(wechat.mchId)}`;
    const nonce = randomBytes(16).toString("hex");
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const message = `GET\n${path}\n${timestamp}\n${nonce}\n\n`;
    const signature = signRsaSha256(message, wechat.privateKey);
    const authorization = `WECHATPAY2-SHA256-RSA2048 mchid="${wechat.mchId}",nonce_str="${nonce}",signature="${signature}",timestamp="${timestamp}",serial_no="${wechat.serialNo}"`;
    const response = await fetch(`${wechat.gateway}${path}`, {
      method: "GET",
      headers: {
        accept: "application/json",
        authorization,
      },
    });
    const raw = await response.text();
    const json = raw ? JSON.parse(raw) : {};
    if (!response.ok) {
      const error = new Error(json.message || `wechat query failed: ${response.status}`);
      error.status = response.status;
      error.data = json;
      throw error;
    }
    return {
      providerTradeNo: json.transaction_id || "",
      status: normalizeProviderStatus("wechat_h5", json.trade_state || ""),
      raw: json,
    };
  }

  async function queryAlipayOrder({ order }) {
    const params = {
      app_id: alipay.appId,
      method: "alipay.trade.query",
      format: "JSON",
      charset: alipay.charset,
      sign_type: alipay.signType,
      timestamp: nowIso(),
      version: "1.0",
      biz_content: JSON.stringify({
        out_trade_no: order.orderId,
      }),
    };
    const signContent = buildAlipaySignContent(params);
    params.sign = signRsaSha256(signContent, alipay.privateKey);
    const response = await fetch(alipay.gateway, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
      },
      body: buildQuery(params),
    });
    const raw = await response.text();
    const json = raw ? JSON.parse(raw) : {};
    const payload = json.alipay_trade_query_response || {};
    if (!response.ok || payload.code !== "10000") {
      const error = new Error(payload.sub_msg || payload.msg || `alipay query failed: ${response.status}`);
      error.status = response.status || 400;
      error.data = json;
      throw error;
    }
    return {
      providerTradeNo: payload.trade_no || "",
      status: normalizeProviderStatus("alipay_h5", payload.trade_status || ""),
      raw: json,
    };
  }

  function decryptWeChatResource(resource) {
    if (!wechat.apiV3Key) {
      throw new Error("PAY_WECHAT_API_V3_KEY is required for notify decrypt");
    }
    const key = Buffer.from(wechat.apiV3Key, "utf8");
    const nonce = Buffer.from(resource.nonce, "utf8");
    const ciphertext = Buffer.from(resource.ciphertext, "base64");
    const associatedData = Buffer.from(resource.associated_data || "", "utf8");
    const authTag = ciphertext.subarray(ciphertext.length - 16);
    const content = ciphertext.subarray(0, ciphertext.length - 16);
    const decipher = createDecipheriv("aes-256-gcm", key, nonce);
    decipher.setAuthTag(authTag);
    if (associatedData.length > 0) decipher.setAAD(associatedData);
    const decoded = Buffer.concat([decipher.update(content), decipher.final()]);
    return JSON.parse(decoded.toString("utf8"));
  }

  function verifyWeChatNotify(req) {
    if (!wechat.platformPublicKey) {
      throw new Error("PAY_WECHAT_PLATFORM_PUBLIC_KEY is required for notify verification");
    }
    const signature = req.headers["wechatpay-signature"];
    const timestamp = req.headers["wechatpay-timestamp"];
    const nonce = req.headers["wechatpay-nonce"];
    const body = getRawBody(req);
    const signContent = `${timestamp}\n${nonce}\n${body}\n`;
    if (!verifyRsaSha256(signContent, signature, wechat.platformPublicKey)) {
      throw new Error("wechat notify signature verification failed");
    }
    const parsed = req.body && typeof req.body === "object" ? req.body : JSON.parse(body || "{}");
    const resource = parsed.resource ? decryptWeChatResource(parsed.resource) : parsed;
    return {
      orderId: resource.out_trade_no || parsed.out_trade_no || "",
      providerTradeNo: resource.transaction_id || "",
      status: normalizeProviderStatus("wechat_h5", resource.trade_state || parsed.trade_state || ""),
      raw: parsed,
    };
  }

  function verifyAlipayNotify(req) {
    if (!alipay.publicKey) {
      throw new Error("PAY_ALIPAY_PUBLIC_KEY is required for notify verification");
    }
    const params = { ...(req.body || {}) };
    const signature = params.sign || "";
    delete params.sign;
    delete params.sign_type;
    const signContent = buildAlipaySignContent(params);
    if (!verifyRsaSha256(signContent, signature, alipay.publicKey)) {
      throw new Error("alipay notify signature verification failed");
    }
    return {
      orderId: params.out_trade_no || "",
      providerTradeNo: params.trade_no || "",
      status: normalizeProviderStatus("alipay_h5", params.trade_status || ""),
      raw: params,
    };
  }

  return {
    summary,
    isConfigured(provider) {
      if (provider === "wechat_h5") return wechat.enabled;
      if (provider === "alipay_h5") return alipay.enabled;
      return false;
    },
    async createOrder(provider, context) {
      if (provider === "wechat_h5") return createWeChatOrder(context);
      if (provider === "alipay_h5") return createAlipayOrder(context);
      throw new Error(`unsupported provider: ${provider}`);
    },
    async queryOrder(provider, context) {
      if (provider === "wechat_h5") return queryWeChatOrder(context);
      if (provider === "alipay_h5") return queryAlipayOrder(context);
      throw new Error(`unsupported provider: ${provider}`);
    },
    verifyNotify(provider, req) {
      if (provider === "wechat_h5") return verifyWeChatNotify(req);
      if (provider === "alipay_h5") return verifyAlipayNotify(req);
      throw new Error(`unsupported provider: ${provider}`);
    },
  };
}

module.exports = {
  createProviderManager,
};
