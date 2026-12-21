// src/types/bookmarks.ts
const ROOT_ID = "__root__";
const DEFAULT_COLUMN_WIDTHS = {
	title: 270,
	url: 240,
	addDate: 130,
	lastModified: 130,
	tags: 150,
	keyword: 130,
	charset: 110,
	folder: 160
};
const DEFAULT_VISIBLE_COLUMNS = [
	"title",
	"url",
	"addDate",
	"tags",
	"keyword"
];
// node_modules/@capacitor/core/dist/index.js
/*! Capacitor: https://capacitorjs.com/ - MIT License */
var ExceptionCode;
(function(ExceptionCode) {
	/**
	* API is not implemented.
	*
	* This usually means the API can't be used because it is not implemented for
	* the current platform.
	*/
	ExceptionCode["Unimplemented"] = "UNIMPLEMENTED";
	/**
	* API is not available.
	*
	* This means the API can't be used right now because:
	*   - it is currently missing a prerequisite, such as network connectivity
	*   - it requires a particular platform or browser version
	*/
	ExceptionCode["Unavailable"] = "UNAVAILABLE";
})(ExceptionCode || (ExceptionCode = {}));
var CapacitorException = class extends Error {
	constructor(message, code, data) {
		super(message);
		this.message = message;
		this.code = code;
		this.data = data;
	}
};
const getPlatformId = (win) => {
	var _a, _b;
	if (win === null || win === void 0 ? void 0 : win.androidBridge) return "android";
	else if ((_b = (_a = win === null || win === void 0 ? void 0 : win.webkit) === null || _a === void 0 ? void 0 : _a.messageHandlers) === null || _b === void 0 ? void 0 : _b.bridge) return "ios";
	else return "web";
};
const createCapacitor = (win) => {
	const capCustomPlatform = win.CapacitorCustomPlatform || null;
	const cap = win.Capacitor || {};
	const Plugins = cap.Plugins = cap.Plugins || {};
	const getPlatform = () => {
		return capCustomPlatform !== null ? capCustomPlatform.name : getPlatformId(win);
	};
	const isNativePlatform = () => getPlatform() !== "web";
	const isPluginAvailable = (pluginName) => {
		const plugin = registeredPlugins.get(pluginName);
		if (plugin === null || plugin === void 0 ? void 0 : plugin.platforms.has(getPlatform())) return true;
		if (getPluginHeader(pluginName)) return true;
		return false;
	};
	const getPluginHeader = (pluginName) => {
		var _a;
		return (_a = cap.PluginHeaders) === null || _a === void 0 ? void 0 : _a.find((h) => h.name === pluginName);
	};
	const handleError = (err) => win.console.error(err);
	const registeredPlugins = /* @__PURE__ */ new Map();
	const registerPlugin = (pluginName, jsImplementations = {}) => {
		const registeredPlugin = registeredPlugins.get(pluginName);
		if (registeredPlugin) {
			console.warn(`Capacitor plugin "${pluginName}" already registered. Cannot register plugins twice.`);
			return registeredPlugin.proxy;
		}
		const platform = getPlatform();
		const pluginHeader = getPluginHeader(pluginName);
		let jsImplementation;
		const loadPluginImplementation = async () => {
			if (!jsImplementation && platform in jsImplementations) jsImplementation = typeof jsImplementations[platform] === "function" ? jsImplementation = await jsImplementations[platform]() : jsImplementation = jsImplementations[platform];
			else if (capCustomPlatform !== null && !jsImplementation && "web" in jsImplementations) jsImplementation = typeof jsImplementations["web"] === "function" ? jsImplementation = await jsImplementations["web"]() : jsImplementation = jsImplementations["web"];
			return jsImplementation;
		};
		const createPluginMethod = (impl, prop) => {
			var _a, _b;
			if (pluginHeader) {
				const methodHeader = pluginHeader === null || pluginHeader === void 0 ? void 0 : pluginHeader.methods.find((m) => prop === m.name);
				if (methodHeader) {
					if (methodHeader.rtype === "promise") return (options) => cap.nativePromise(pluginName, prop.toString(), options);
					else return (options, callback) => cap.nativeCallback(pluginName, prop.toString(), options, callback);
				} else if (impl) return (_a = impl[prop]) === null || _a === void 0 ? void 0 : _a.bind(impl);
			} else if (impl) return (_b = impl[prop]) === null || _b === void 0 ? void 0 : _b.bind(impl);
			else throw new CapacitorException(`"${pluginName}" plugin is not implemented on ${platform}`, ExceptionCode.Unimplemented);
		};
		const createPluginMethodWrapper = (prop) => {
			let remove;
			const wrapper = (...args) => {
				const p = loadPluginImplementation().then((impl) => {
					const fn = createPluginMethod(impl, prop);
					if (fn) {
						const p = fn(...args);
						remove = p === null || p === void 0 ? void 0 : p.remove;
						return p;
					} else throw new CapacitorException(`"${pluginName}.${prop}()" is not implemented on ${platform}`, ExceptionCode.Unimplemented);
				});
				if (prop === "addListener") p.remove = async () => remove();
				return p;
			};
			wrapper.toString = () => `${prop.toString()}() { [capacitor code] }`;
			Object.defineProperty(wrapper, "name", {
				value: prop,
				writable: false,
				configurable: false
			});
			return wrapper;
		};
		const addListener = createPluginMethodWrapper("addListener");
		const removeListener = createPluginMethodWrapper("removeListener");
		const addListenerNative = (eventName, callback) => {
			const call = addListener({ eventName }, callback).then((callbackId) => callbackId);
			const remove = async () => {
				const callbackId = await call;
				await removeListener({
					eventName,
					callbackId
				});
			};
			const p = new Promise((resolve) => call.then(() => resolve({ remove })));
			p.remove = async () => {
				console.warn(`Using addListener() without 'await' is deprecated.`);
				await remove();
			};
			return p;
		};
		const proxy = new Proxy({}, { get(_, prop) {
			switch (prop) {
				case "$$typeof": return;
				case "toJSON": return () => ({});
				case "addListener": return pluginHeader ? addListenerNative : addListener;
				case "removeListener": return removeListener;
				default: return createPluginMethodWrapper(prop);
			}
		} });
		Plugins[pluginName] = proxy;
		registeredPlugins.set(pluginName, {
			name: pluginName,
			proxy,
			platforms: /* @__PURE__ */ new Set([...Object.keys(jsImplementations), ...pluginHeader ? [platform] : []])
		});
		return proxy;
	};
	if (!cap.convertFileSrc) cap.convertFileSrc = (filePath) => filePath;
	cap.getPlatform = getPlatform;
	cap.handleError = handleError;
	cap.isNativePlatform = isNativePlatform;
	cap.isPluginAvailable = isPluginAvailable;
	cap.registerPlugin = registerPlugin;
	cap.Exception = CapacitorException;
	cap.DEBUG = !!cap.DEBUG;
	cap.isLoggingEnabled = !!cap.isLoggingEnabled;
	return cap;
};
const initCapacitorGlobal = (win) => win.Capacitor = createCapacitor(win);
const Capacitor = /*#__PURE__*/ initCapacitorGlobal(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : typeof window !== "undefined" ? window : typeof global !== "undefined" ? global : {});
const registerPlugin = Capacitor.registerPlugin;
/**
* Base class web plugins should extend.
*/
var WebPlugin = class {
	constructor() {
		this.listeners = {};
		this.retainedEventArguments = {};
		this.windowListeners = {};
	}
	addListener(eventName, listenerFunc) {
		let firstListener = false;
		if (!this.listeners[eventName]) {
			this.listeners[eventName] = [];
			firstListener = true;
		}
		this.listeners[eventName].push(listenerFunc);
		const windowListener = this.windowListeners[eventName];
		if (windowListener && !windowListener.registered) this.addWindowListener(windowListener);
		if (firstListener) this.sendRetainedArgumentsForEvent(eventName);
		const remove = async () => this.removeListener(eventName, listenerFunc);
		return Promise.resolve({ remove });
	}
	async removeAllListeners() {
		this.listeners = {};
		for (const listener in this.windowListeners) this.removeWindowListener(this.windowListeners[listener]);
		this.windowListeners = {};
	}
	notifyListeners(eventName, data, retainUntilConsumed) {
		const listeners = this.listeners[eventName];
		if (!listeners) {
			if (retainUntilConsumed) {
				let args = this.retainedEventArguments[eventName];
				if (!args) args = [];
				args.push(data);
				this.retainedEventArguments[eventName] = args;
			}
			return;
		}
		listeners.forEach((listener) => listener(data));
	}
	hasListeners(eventName) {
		var _a;
		return !!((_a = this.listeners[eventName]) === null || _a === void 0 ? void 0 : _a.length);
	}
	registerWindowListener(windowEventName, pluginEventName) {
		this.windowListeners[pluginEventName] = {
			registered: false,
			windowEventName,
			pluginEventName,
			handler: (event) => {
				this.notifyListeners(pluginEventName, event);
			}
		};
	}
	unimplemented(msg = "not implemented") {
		return new Capacitor.Exception(msg, ExceptionCode.Unimplemented);
	}
	unavailable(msg = "not available") {
		return new Capacitor.Exception(msg, ExceptionCode.Unavailable);
	}
	async removeListener(eventName, listenerFunc) {
		const listeners = this.listeners[eventName];
		if (!listeners) return;
		const index = listeners.indexOf(listenerFunc);
		if (index !== -1) this.listeners[eventName].splice(index, 1);
		if (!this.listeners[eventName].length) this.removeWindowListener(this.windowListeners[eventName]);
	}
	addWindowListener(handle) {
		window.addEventListener(handle.windowEventName, handle.handler);
		handle.registered = true;
	}
	removeWindowListener(handle) {
		if (!handle) return;
		window.removeEventListener(handle.windowEventName, handle.handler);
		handle.registered = false;
	}
	sendRetainedArgumentsForEvent(eventName) {
		const args = this.retainedEventArguments[eventName];
		if (!args) return;
		delete this.retainedEventArguments[eventName];
		args.forEach((arg) => {
			this.notifyListeners(eventName, arg);
		});
	}
};
/******** END WEB VIEW PLUGIN ********/
/******** COOKIES PLUGIN ********/
/**
* Safely web encode a string value (inspired by js-cookie)
* @param str The string value to encode
*/
const encode = (str) => encodeURIComponent(str).replace(/%(2[346B]|5E|60|7C)/g, decodeURIComponent).replace(/[()]/g, escape);
/**
* Safely web decode a string value (inspired by js-cookie)
* @param str The string value to decode
*/
const decode = (str) => str.replace(/(%[\dA-F]{2})+/gi, decodeURIComponent);
var CapacitorCookiesPluginWeb = class extends WebPlugin {
	async getCookies() {
		const cookies = document.cookie;
		const cookieMap = {};
		cookies.split(";").forEach((cookie) => {
			if (cookie.length <= 0) return;
			let [key, value] = cookie.replace(/=/, "CAP_COOKIE").split("CAP_COOKIE");
			key = decode(key).trim();
			value = decode(value).trim();
			cookieMap[key] = value;
		});
		return cookieMap;
	}
	async setCookie(options) {
		try {
			const encodedKey = encode(options.key);
			const encodedValue = encode(options.value);
			const expires = options.expires ? `; expires=${options.expires.replace("expires=", "")}` : "";
			const path = (options.path || "/").replace("path=", "");
			const domain = options.url != null && options.url.length > 0 ? `domain=${options.url}` : "";
			document.cookie = `${encodedKey}=${encodedValue || ""}${expires}; path=${path}; ${domain};`;
		} catch (error) {
			return Promise.reject(error);
		}
	}
	async deleteCookie(options) {
		try {
			document.cookie = `${options.key}=; Max-Age=0`;
		} catch (error) {
			return Promise.reject(error);
		}
	}
	async clearCookies() {
		try {
			const cookies = document.cookie.split(";") || [];
			for (const cookie of cookies) document.cookie = cookie.replace(/^ +/, "").replace(/=.*/, `=;expires=${(/* @__PURE__ */ new Date()).toUTCString()};path=/`);
		} catch (error) {
			return Promise.reject(error);
		}
	}
	async clearAllCookies() {
		try {
			await this.clearCookies();
		} catch (error) {
			return Promise.reject(error);
		}
	}
};
registerPlugin("CapacitorCookies", { web: () => new CapacitorCookiesPluginWeb() });
/**
* Read in a Blob value and return it as a base64 string
* @param blob The blob value to convert to a base64 string
*/
const readBlobAsBase64 = async (blob) => new Promise((resolve, reject) => {
	const reader = new FileReader();
	reader.onload = () => {
		const base64String = reader.result;
		resolve(base64String.indexOf(",") >= 0 ? base64String.split(",")[1] : base64String);
	};
	reader.onerror = (error) => reject(error);
	reader.readAsDataURL(blob);
});
/**
* Normalize an HttpHeaders map by lowercasing all of the values
* @param headers The HttpHeaders object to normalize
*/
const normalizeHttpHeaders = (headers = {}) => {
	const originalKeys = Object.keys(headers);
	return Object.keys(headers).map((k) => k.toLocaleLowerCase()).reduce((acc, key, index) => {
		acc[key] = headers[originalKeys[index]];
		return acc;
	}, {});
};
/**
* Builds a string of url parameters that
* @param params A map of url parameters
* @param shouldEncode true if you should encodeURIComponent() the values (true by default)
*/
const buildUrlParams = (params, shouldEncode = true) => {
	if (!params) return null;
	return Object.entries(params).reduce((accumulator, entry) => {
		const [key, value] = entry;
		let encodedValue;
		let item;
		if (Array.isArray(value)) {
			item = "";
			value.forEach((str) => {
				encodedValue = shouldEncode ? encodeURIComponent(str) : str;
				item += `${key}=${encodedValue}&`;
			});
			item.slice(0, -1);
		} else {
			encodedValue = shouldEncode ? encodeURIComponent(value) : value;
			item = `${key}=${encodedValue}`;
		}
		return `${accumulator}&${item}`;
	}, "").substr(1);
};
/**
* Build the RequestInit object based on the options passed into the initial request
* @param options The Http plugin options
* @param extra Any extra RequestInit values
*/
const buildRequestInit = (options, extra = {}) => {
	const output = Object.assign({
		method: options.method || "GET",
		headers: options.headers
	}, extra);
	const type = normalizeHttpHeaders(options.headers)["content-type"] || "";
	if (typeof options.data === "string") output.body = options.data;
	else if (type.includes("application/x-www-form-urlencoded")) {
		const params = new URLSearchParams();
		for (const [key, value] of Object.entries(options.data || {})) params.set(key, value);
		output.body = params.toString();
	} else if (type.includes("multipart/form-data") || options.data instanceof FormData) {
		const form = new FormData();
		if (options.data instanceof FormData) options.data.forEach((value, key) => {
			form.append(key, value);
		});
		else for (const key of Object.keys(options.data)) form.append(key, options.data[key]);
		output.body = form;
		const headers = new Headers(output.headers);
		headers.delete("content-type");
		output.headers = headers;
	} else if (type.includes("application/json") || typeof options.data === "object") output.body = JSON.stringify(options.data);
	return output;
};
var CapacitorHttpPluginWeb = class extends WebPlugin {
	/**
	* Perform an Http request given a set of options
	* @param options Options to build the HTTP request
	*/
	async request(options) {
		const requestInit = buildRequestInit(options, options.webFetchExtra);
		const urlParams = buildUrlParams(options.params, options.shouldEncodeUrlParams);
		const url = urlParams ? `${options.url}?${urlParams}` : options.url;
		const response = await fetch(url, requestInit);
		const contentType = response.headers.get("content-type") || "";
		let { responseType = "text" } = response.ok ? options : {};
		if (contentType.includes("application/json")) responseType = "json";
		let data;
		let blob;
		switch (responseType) {
			case "arraybuffer":
			case "blob":
				blob = await response.blob();
				data = await readBlobAsBase64(blob);
				break;
			case "json":
				data = await response.json();
				break;
			default: data = await response.text();
		}
		const headers = {};
		response.headers.forEach((value, key) => {
			headers[key] = value;
		});
		return {
			data,
			headers,
			status: response.status,
			url: response.url
		};
	}
	/**
	* Perform an Http GET request given a set of options
	* @param options Options to build the HTTP request
	*/
	async get(options) {
		return this.request(Object.assign(Object.assign({}, options), { method: "GET" }));
	}
	/**
	* Perform an Http POST request given a set of options
	* @param options Options to build the HTTP request
	*/
	async post(options) {
		return this.request(Object.assign(Object.assign({}, options), { method: "POST" }));
	}
	/**
	* Perform an Http PUT request given a set of options
	* @param options Options to build the HTTP request
	*/
	async put(options) {
		return this.request(Object.assign(Object.assign({}, options), { method: "PUT" }));
	}
	/**
	* Perform an Http PATCH request given a set of options
	* @param options Options to build the HTTP request
	*/
	async patch(options) {
		return this.request(Object.assign(Object.assign({}, options), { method: "PATCH" }));
	}
	/**
	* Perform an Http DELETE request given a set of options
	* @param options Options to build the HTTP request
	*/
	async delete(options) {
		return this.request(Object.assign(Object.assign({}, options), { method: "DELETE" }));
	}
};
registerPlugin("CapacitorHttp", { web: () => new CapacitorHttpPluginWeb() });
/******** END HTTP PLUGIN ********/
/******** SYSTEM BARS PLUGIN ********/
/**
* Available status bar styles.
*/
var SystemBarsStyle;
(function(SystemBarsStyle) {
	/**
	* Light system bar content on a dark background.
	*
	* @since 8.0.0
	*/
	SystemBarsStyle["Dark"] = "DARK";
	/**
	* For dark system bar content on a light background.
	*
	* @since 8.0.0
	*/
	SystemBarsStyle["Light"] = "LIGHT";
	/**
	* The style is based on the device appearance or the underlying content.
	* If the device is using Dark mode, the system bars content will be light.
	* If the device is using Light mode, the system bars content will be dark.
	*
	* @since 8.0.0
	*/
	SystemBarsStyle["Default"] = "DEFAULT";
})(SystemBarsStyle || (SystemBarsStyle = {}));
/**
* Available system bar types.
*/
var SystemBarType;
(function(SystemBarType) {
	/**
	* The top status bar on both Android and iOS.
	*
	* @since 8.0.0
	*/
	SystemBarType["StatusBar"] = "StatusBar";
	/**
	* The navigation bar (or gesture bar on iOS) on both Android and iOS.
	*
	* @since 8.0.0
	*/
	SystemBarType["NavigationBar"] = "NavigationBar";
})(SystemBarType || (SystemBarType = {}));
var SystemBarsPluginWeb = class extends WebPlugin {
	async setStyle() {
		this.unavailable("not available for web");
	}
	async setAnimation() {
		this.unavailable("not available for web");
	}
	async show() {
		this.unavailable("not available for web");
	}
	async hide() {
		this.unavailable("not available for web");
	}
};
registerPlugin("SystemBars", { web: () => new SystemBarsPluginWeb() });
registerPlugin("LinkLoomFiles");
const ALLOWED_COLUMNS = /* @__PURE__ */ new Set([
	"title",
	"url",
	"addDate",
	"lastModified",
	"tags",
	"keyword",
	"charset",
	"folder"
]);
const ALLOWED_SORT_FIELDS = /* @__PURE__ */ new Set([
	"order",
	"title",
	"url",
	"addDate",
	"lastModified",
	"tags",
	"keyword",
	"charset"
]);
function isSafeIconDataUri(uri) {
	if (!uri || typeof uri !== "string") return false;
	const trimmed = uri.trim();
	if (trimmed.length === 0 || trimmed.length > 262144) return false;
	const match = /^data:image\/(png|jpeg|jpg|gif|webp|x-icon|vnd\.microsoft\.icon|bmp|avif|svg\+xml)(;[a-z0-9=+-]+)*(;base64)?,/i.exec(trimmed);
	if (!match) return false;
	if (match[1].toLowerCase() === "svg+xml") {
		const rawPayload = trimmed.slice(match[0].length);
		let decoded = "";
		try {
			decoded = match[3] ? atob(rawPayload) : decodeURIComponent(rawPayload);
		} catch {
			return false;
		}
		const lower = decoded.toLowerCase();
		if (lower.includes("<script") || lower.includes("foreignobject") || /\son[a-z]+\s*=/.test(lower) || /https?:\/\//i.test(lower)) return false;
	}
	return true;
}
function sanitizeSettings(raw) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
	const obj = raw;
	const out = {};
	if (obj.theme === "light" || obj.theme === "dark") out.theme = obj.theme;
	if (obj.language === "ru" || obj.language === "en") out.language = obj.language;
	if (typeof obj.uiScale === "number" && Number.isFinite(obj.uiScale)) out.uiScale = Math.max(.8, Math.min(1.4, obj.uiScale));
	if (typeof obj.treeWidth === "number" && Number.isFinite(obj.treeWidth)) out.treeWidth = Math.round(Math.max(180, Math.min(440, obj.treeWidth)));
	if (Array.isArray(obj.visibleColumns)) {
		const filtered = obj.visibleColumns.filter((c) => typeof c === "string" && ALLOWED_COLUMNS.has(c));
		out.visibleColumns = filtered.length > 0 ? filtered : [...DEFAULT_VISIBLE_COLUMNS];
	}
	if (obj.columnWidths && typeof obj.columnWidths === "object" && !Array.isArray(obj.columnWidths)) {
		const widths = { ...DEFAULT_COLUMN_WIDTHS };
		const cw = obj.columnWidths;
		ALLOWED_COLUMNS.forEach((col) => {
			const val = cw[col];
			if (typeof val === "number" && Number.isFinite(val)) widths[col] = Math.round(Math.max(85, Math.min(620, val)));
		});
		out.columnWidths = widths;
	}
	if (typeof obj.sortField === "string" && ALLOWED_SORT_FIELDS.has(obj.sortField)) out.sortField = obj.sortField;
	if (obj.sortDirection === "asc" || obj.sortDirection === "desc") out.sortDirection = obj.sortDirection;
	return out;
}
// src/workers/bookmarkWorker.ts
const workerSelf = self;
const FORBIDDEN_KEYS = /* @__PURE__ */ new Set([
	"__proto__",
	"constructor",
	"prototype",
	"__PROTO__",
	"CONSTRUCTOR",
	"PROTOTYPE"
]);
const MAX_FOLDER_DEPTH = 150;
function sanitizeRawAttributes(raw) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return void 0;
	const out = {};
	let count = 0;
	for (const [k, v] of Object.entries(raw)) {
		if (FORBIDDEN_KEYS.has(k) || typeof v !== "string") continue;
		out[k] = v;
		count++;
	}
	return count > 0 ? out : void 0;
}
function sanitizeBackupNodes(rawNodes) {
	const MAX_BACKUP_NODES = 5e5;
	const MAX_ID_LENGTH = 512;
	const MAX_TITLE_LENGTH = 16384;
	const MAX_URL_LENGTH = 65536;
	const MAX_DESCRIPTION_LENGTH = 65536;
	if (rawNodes.length > MAX_BACKUP_NODES) throw new Error(`Backup contains too many items (${rawNodes.length}). Maximum supported: ${MAX_BACKUP_NODES}.`);
	const valid = [];
	const ids = /* @__PURE__ */ new Set();
	for (let i = 0; i < rawNodes.length; i++) {
		const item = rawNodes[i];
		if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error(`Invalid backup: item ${i + 1} is not an object.`);
		const n = item;
		if (typeof n.id !== "string" || !n.id || n.id.length > MAX_ID_LENGTH || n.id === "__root__") throw new Error(`Invalid backup: item ${i + 1} has an invalid ID.`);
		if (ids.has(n.id)) throw new Error(`Invalid backup: duplicate item ID "${n.id}".`);
		ids.add(n.id);
		if (n.type !== "folder" && n.type !== "bookmark" && n.type !== "separator") throw new Error(`Invalid backup: item "${n.id}" has an unsupported type.`);
		if (n.parentId !== void 0 && n.parentId !== null && typeof n.parentId !== "string") throw new Error(`Invalid backup: item "${n.id}" has an invalid parent ID.`);
		if (typeof n.title === "string" && n.title.length > MAX_TITLE_LENGTH) throw new Error(`Invalid backup: title for item "${n.id}" is too long.`);
		if (typeof n.url === "string" && n.url.length > MAX_URL_LENGTH) throw new Error(`Invalid backup: URL for item "${n.id}" is too long.`);
		if (typeof n.description === "string" && n.description.length > MAX_DESCRIPTION_LENGTH) throw new Error(`Invalid backup: description for item "${n.id}" is too long.`);
		const node = {
			id: n.id,
			parentId: typeof n.parentId === "string" && n.parentId ? n.parentId : null,
			order: typeof n.order === "number" && Number.isFinite(n.order) ? n.order : i,
			type: n.type,
			title: typeof n.title === "string" ? n.title : ""
		};
		if (typeof n.url === "string") node.url = n.url;
		if (typeof n.description === "string") node.description = n.description;
		if (typeof n.addDate === "number" && Number.isFinite(n.addDate)) node.addDate = n.addDate;
		if (typeof n.lastModified === "number" && Number.isFinite(n.lastModified)) node.lastModified = n.lastModified;
		if (typeof n.iconUri === "string") node.iconUri = n.iconUri;
		if (typeof n.iconHash === "string") node.iconHash = n.iconHash;
		if (Array.isArray(n.tags)) {
			const tags = n.tags.filter((t) => typeof t === "string" && t.length > 0);
			if (tags.length > 0) node.tags = tags;
		}
		if (typeof n.keyword === "string") node.keyword = n.keyword;
		if (typeof n.charset === "string") node.charset = n.charset;
		if (n.folderRole === "root" || n.folderRole === "menu" || n.folderRole === "toolbar" || n.folderRole === "other" || n.folderRole === "mobile" || n.folderRole === "custom") node.folderRole = n.folderRole;
		if (typeof n.folded === "boolean") node.folded = n.folded;
		if (typeof n.isSpecialPlace === "boolean") node.isSpecialPlace = n.isSpecialPlace;
		const rawAttrs = sanitizeRawAttributes(n.rawAttributes);
		if (rawAttrs) node.rawAttributes = rawAttrs;
		if (Array.isArray(n.extraIcons)) {
			const extras = n.extraIcons.filter((x) => typeof x === "string");
			if (extras.length > 0) node.extraIcons = extras;
		}
		valid.push(node);
	}
	const nodeById = new Map(valid.map((node) => [node.id, node]));
	for (const node of valid) {
		if (!node.parentId || node.parentId === "__root__") continue;
		const parent = nodeById.get(node.parentId);
		if (!parent) throw new Error(`Invalid backup: parent "${node.parentId}" for item "${node.id}" does not exist.`);
		if (parent.type !== "folder") throw new Error(`Invalid backup: parent "${node.parentId}" for item "${node.id}" is not a folder.`);
	}
	const state = /* @__PURE__ */ new Map();
	for (const node of valid) {
		if (state.get(node.id) === 2) continue;
		const path = [];
		let current = node.id;
		while (current && current !== "__root__") {
			const currentState = state.get(current) ?? 0;
			if (currentState === 2) break;
			if (currentState === 1) throw new Error(`Invalid backup: circular folder relationship detected at "${current}".`);
			state.set(current, 1);
			path.push(current);
			current = nodeById.get(current)?.parentId ?? null;
		}
		for (const id of path) state.set(id, 2);
	}
	return valid;
}
function sanitizeBackupIcons(rawIcons) {
	if (!Array.isArray(rawIcons)) return [];
	const valid = [];
	for (const item of rawIcons) {
		if (!item || typeof item !== "object" || Array.isArray(item)) continue;
		const rec = item;
		if (typeof rec.hash === "string" && rec.hash.length > 0 && typeof rec.dataUri === "string" && isSafeIconDataUri(rec.dataUri)) valid.push({
			hash: rec.hash,
			dataUri: rec.dataUri
		});
	}
	return valid;
}
function makeId(counter) {
	return `bm_${Date.now().toString(36)}_${counter.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}
function hashDataUri(str) {
	let h1 = 0x811c9dc5;
	let h2 = 0x9e3779b9;
	for (let i = 0; i < str.length; i++) {
		const c = str.charCodeAt(i);
		h1 ^= c;
		h1 = Math.imul(h1, 16777619);
		h2 ^= c + ((i & 255) << 3);
		h2 = Math.imul(h2, 0x85ebca6b);
	}
	return `${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}_${str.length.toString(36)}`;
}
const namedEntities = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: "\"",
	apos: "'",
	nbsp: "\xA0"
};
function decodeHtmlEntities(input) {
	if (input.indexOf("&") === -1) return input;
	return input.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (match, ent) => {
		if (ent[0] === "#") {
			const code = ent[1] === "x" || ent[1] === "X" ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
			if (!Number.isNaN(code) && code > 0 && code <= 1114111) return String.fromCodePoint(code);
			return match;
		}
		return namedEntities[ent] ?? match;
	});
}
function escapeHtmlAttr(val) {
	return val.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeHtmlText(val) {
	return val.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function parseAttributes(attrSlice) {
	const attrs = [];
	const len = attrSlice.length;
	let i = 0;
	while (i < len) {
		while (i < len && attrSlice.charCodeAt(i) <= 32) i++;
		if (i >= len) break;
		const nameStart = i;
		while (i < len) {
			const ch = attrSlice.charCodeAt(i);
			if (ch === 61 || ch <= 32 || ch === 47) break;
			i++;
		}
		const rawKey = attrSlice.slice(nameStart, i).trim().toUpperCase();
		if (!rawKey) {
			i++;
			continue;
		}
		while (i < len && attrSlice.charCodeAt(i) <= 32) i++;
		let value = "";
		if (i < len && attrSlice.charCodeAt(i) === 61) {
			i++;
			while (i < len && attrSlice.charCodeAt(i) <= 32) i++;
			if (i < len) {
				const q = attrSlice.charCodeAt(i);
				if (q === 34 || q === 39) {
					i++;
					const valStart = i;
					while (i < len && attrSlice.charCodeAt(i) !== q) i++;
					value = decodeHtmlEntities(attrSlice.slice(valStart, i));
					if (i < len) i++;
				} else {
					const valStart = i;
					while (i < len && attrSlice.charCodeAt(i) > 32) i++;
					value = decodeHtmlEntities(attrSlice.slice(valStart, i));
				}
			}
		}
		attrs.push({
			key: rawKey,
			value
		});
	}
	return attrs;
}
function pushWarning(map, code, messageRu, messageEn, sample) {
	const existing = map.get(code);
	if (existing) {
		existing.count += 1;
		if (!existing.sample && sample) existing.sample = sample;
	} else map.set(code, {
		code,
		messageRu,
		messageEn,
		sample,
		count: 1
	});
}
function parseNetscapeHtml(requestId, html) {
	const t0 = performance.now();
	const nodes = [];
	const iconMap = /* @__PURE__ */ new Map();
	const warningsMap = /* @__PURE__ */ new Map();
	const orderCounterByParent = /* @__PURE__ */ new Map();
	const nextOrder = (parentId) => {
		const cur = orderCounterByParent.get(parentId) ?? 0;
		orderCounterByParent.set(parentId, cur + 1);
		return cur;
	};
	let idCounter = 1;
	const folderStack = [ROOT_ID];
	let pendingFolderId = null;
	let lastCreatedNode = null;
	let sourceType = "chromium-html";
	let bookmarksCount = 0;
	let foldersCount = 0;
	let separatorsCount = 0;
	let insideH3 = false;
	let insideA = false;
	let insideDD = false;
	let currentFolderAttrs = [];
	let currentBookmarkAttrs = [];
	let textStart = 0;
	let ddBuffer = "";
	const totalLen = html.length;
	let lastProgressAt = 0;
	const commitDDIfAny = () => {
		if (insideDD && lastCreatedNode) {
			const cleaned = decodeHtmlEntities(ddBuffer).replace(/\r\n/g, "\n").trim();
			if (cleaned) lastCreatedNode.description = cleaned;
		}
		insideDD = false;
		ddBuffer = "";
	};
	const currentParentId = () => folderStack[folderStack.length - 1] ?? "__root__";
	let i = 0;
	while (i < totalLen) {
		const lt = html.indexOf("<", i);
		if (lt === -1) {
			if (insideDD) ddBuffer += html.slice(i);
			break;
		}
		if (insideDD && lt > i) ddBuffer += html.slice(i, lt);
		if (html.startsWith("<!--", lt)) {
			const endComment = html.indexOf("-->", lt + 4);
			i = endComment === -1 ? totalLen : endComment + 3;
			continue;
		}
		let gt = lt + 1;
		let quote = null;
		while (gt < totalLen) {
			const ch = html.charCodeAt(gt);
			if (quote !== null) {
				if (ch === quote) quote = null;
			} else if (ch === 34 || ch === 39) quote = ch;
			else if (ch === 62) break;
			gt++;
		}
		if (gt >= totalLen) break;
		const rawTag = html.slice(lt + 1, gt).trim();
		i = gt + 1;
		if (i - lastProgressAt > 45e4) {
			lastProgressAt = i;
			workerSelf.postMessage({
				requestId,
				type: "PROGRESS",
				percent: Math.min(92, Math.round(i / totalLen * 90)),
				processed: nodes.length
			});
		}
		if (!rawTag || rawTag[0] === "!") continue;
		let spaceIdx = -1;
		for (let k = 0; k < rawTag.length; k++) if (rawTag.charCodeAt(k) <= 32) {
			spaceIdx = k;
			break;
		}
		const tagName = (spaceIdx === -1 ? rawTag : rawTag.slice(0, spaceIdx)).toUpperCase();
		const attrSlice = spaceIdx === -1 ? "" : rawTag.slice(spaceIdx + 1);
		if (tagName === "DD") {
			commitDDIfAny();
			insideDD = true;
			ddBuffer = "";
			continue;
		}
		if (insideDD && (tagName === "DT" || tagName === "DL" || tagName === "/DL" || tagName === "HR" || tagName === "H3" || tagName === "A" || tagName === "/P")) commitDDIfAny();
		if (tagName === "HR") {
			pendingFolderId = null;
			const parentId = currentParentId();
			const sep = {
				id: makeId(idCounter++),
				parentId,
				order: nextOrder(parentId),
				type: "separator",
				title: "───"
			};
			nodes.push(sep);
			lastCreatedNode = sep;
			separatorsCount++;
			sourceType = "firefox-html";
			continue;
		}
		if (tagName === "DT") {
			pendingFolderId = null;
			continue;
		}
		if (tagName === "DL") {
			if (pendingFolderId) {
				folderStack.push(pendingFolderId);
				pendingFolderId = null;
			}
			continue;
		}
		if (tagName === "/DL") {
			pendingFolderId = null;
			if (folderStack.length > 1) folderStack.pop();
			else pushWarning(warningsMap, "UNEXPECTED_CLOSE_DL", "Обнаружены лишние закрывающие теги </DL> в структуре HTML (исправлено автоматически).", "Extra closing </DL> tags detected in HTML structure (auto-recovered).");
			continue;
		}
		if (tagName === "H3") {
			insideH3 = true;
			currentFolderAttrs = parseAttributes(attrSlice);
			textStart = i;
			continue;
		}
		if (tagName === "/H3" && insideH3) {
			insideH3 = false;
			const title = decodeHtmlEntities(html.slice(textStart, lt)).trim();
			const parentId = currentParentId();
			const node = {
				id: makeId(idCounter++),
				parentId,
				order: nextOrder(parentId),
				type: "folder",
				title: title || "Folder",
				folderRole: "custom"
			};
			const rawAttrs = {};
			for (const { key, value } of currentFolderAttrs) if (key === "ADD_DATE") {
				const num = parseInt(value, 10);
				if (!Number.isNaN(num)) node.addDate = num;
			} else if (key === "LAST_MODIFIED") {
				const num = parseInt(value, 10);
				if (!Number.isNaN(num)) node.lastModified = num;
			} else if (key === "PERSONAL_TOOLBAR_FOLDER") {
				if (value.toLowerCase() === "true") node.folderRole = "toolbar";
				rawAttrs[key] = value;
			} else if (key === "FOLDED") {
				node.folded = true;
				rawAttrs[key] = value;
			} else if (!FORBIDDEN_KEYS.has(key)) rawAttrs[key] = value;
			if (Object.keys(rawAttrs).length > 0) node.rawAttributes = rawAttrs;
			nodes.push(node);
			pendingFolderId = node.id;
			lastCreatedNode = node;
			foldersCount++;
			continue;
		}
		if (tagName === "A") {
			insideA = true;
			currentBookmarkAttrs = parseAttributes(attrSlice);
			textStart = i;
			continue;
		}
		if (tagName === "/A" && insideA) {
			insideA = false;
			const title = decodeHtmlEntities(html.slice(textStart, lt)).trim();
			const parentId = currentParentId();
			const node = {
				id: makeId(idCounter++),
				parentId,
				order: nextOrder(parentId),
				type: "bookmark",
				title
			};
			const rawAttrs = {};
			let seenIcon = false;
			for (const { key, value } of currentBookmarkAttrs) if (key === "HREF") {
				node.url = value;
				if (value.startsWith("place:")) {
					node.isSpecialPlace = true;
					sourceType = "firefox-html";
				}
			} else if (key === "ADD_DATE") {
				const num = parseInt(value, 10);
				if (!Number.isNaN(num)) node.addDate = num;
			} else if (key === "LAST_MODIFIED") {
				const num = parseInt(value, 10);
				if (!Number.isNaN(num)) node.lastModified = num;
			} else if (key === "ICON_URI") {
				node.iconUri = value;
				sourceType = "firefox-html";
			} else if (key === "ICON") {
				if (!seenIcon) {
					seenIcon = true;
					if (value && isSafeIconDataUri(value)) {
						const hash = hashDataUri(value);
						if (!iconMap.has(hash)) iconMap.set(hash, value);
						node.iconHash = hash;
					}
				} else {
					if (!node.extraIcons) node.extraIcons = [];
					node.extraIcons.push(value);
					pushWarning(warningsMap, "DUPLICATE_ATTR", "В исходном файле найдены дублирующиеся атрибуты ICON у некоторых закладок (сохранены без потерь).", "Duplicate ICON attributes found on some bookmarks (preserved losslessly).", title || node.url);
				}
			} else if (key === "TAGS") {
				const parsedTags = value.split(",").map((t) => t.trim()).filter(Boolean);
				if (parsedTags.length > 0) node.tags = parsedTags;
				sourceType = "firefox-html";
			} else if (key === "SHORTCUTURL") {
				node.keyword = value;
				sourceType = "firefox-html";
			} else if (key === "LAST_CHARSET") {
				node.charset = value;
				sourceType = "firefox-html";
			} else if (!FORBIDDEN_KEYS.has(key)) rawAttrs[key] = value;
			if (!node.url) pushWarning(warningsMap, "INVALID_URL", "Обнаружены закладки без атрибута HREF (сохранены с пустым URL).", "Bookmarks missing HREF attribute were detected (preserved with empty URL).", title);
			if (Object.keys(rawAttrs).length > 0) node.rawAttributes = rawAttrs;
			nodes.push(node);
			lastCreatedNode = node;
			bookmarksCount++;
			continue;
		}
	}
	commitDDIfAny();
	if (folderStack.length > 1) pushWarning(warningsMap, "UNCLOSED_FOLDERS", "Несколько папок в файле не имели закрывающего тега </DL> (структура восстановлена).", "Some folders in the file lacked closing </DL> tags (hierarchy recovered).");
	if (nodes.length === 0) pushWarning(warningsMap, "EMPTY_FILE", "В файле не найдено ни одной закладки или папки формата Netscape HTML.", "No bookmarks or folders were found in this Netscape HTML file.");
	const icons = [];
	iconMap.forEach((dataUri, hash) => {
		icons.push({
			hash,
			dataUri
		});
	});
	return {
		nodes,
		icons,
		report: {
			sourceType,
			totalNodes: nodes.length,
			bookmarksCount,
			foldersCount,
			separatorsCount,
			iconsDeduplicated: icons.length,
			warnings: Array.from(warningsMap.values()),
			durationMs: Math.round(performance.now() - t0)
		}
	};
}
function chromeTimestampToUnix(ts) {
	if (!ts) return void 0;
	const num = Number(ts);
	if (!Number.isFinite(num) || num <= 0) return void 0;
	const unix = Math.floor(num / 1e6 - 0x2b6109100);
	return unix > 0 ? unix : void 0;
}
function parseChromiumJson(jsonText) {
	const t0 = performance.now();
	const parsed = JSON.parse(jsonText);
	const nodes = [];
	let idCounter = 1;
	let bookmarksCount = 0;
	let foldersCount = 0;
	let skippedDepthCount = 0;
	const countSubtreeNodes = (root) => {
		const stack = [root];
		let count = 0;
		while (stack.length > 0) {
			const current = stack.pop();
			count += 1;
			if (Array.isArray(current.children)) {
				for (const child of current.children) if (child && typeof child === "object") stack.push(child);
			}
		}
		return count;
	};
	const walk = (item, parentId, order, depth, role) => {
		if (depth > MAX_FOLDER_DEPTH) {
			skippedDepthCount += countSubtreeNodes(item);
			return;
		}
		const id = makeId(idCounter++);
		if (item.type === "folder" || item.children) {
			const folder = {
				id,
				parentId,
				order,
				type: "folder",
				title: typeof item.name === "string" ? item.name : "Folder",
				addDate: chromeTimestampToUnix(item.date_added),
				lastModified: chromeTimestampToUnix(item.date_modified),
				folderRole: role ?? "custom"
			};
			const meta = sanitizeRawAttributes(item.meta_info);
			if (meta) folder.rawAttributes = meta;
			nodes.push(folder);
			foldersCount++;
			const children = Array.isArray(item.children) ? item.children : [];
			for (let i = 0; i < children.length; i++) walk(children[i], id, i, depth + 1);
		} else {
			const bm = {
				id,
				parentId,
				order,
				type: "bookmark",
				title: typeof item.name === "string" ? item.name : typeof item.url === "string" ? item.url : "",
				url: typeof item.url === "string" ? item.url : "",
				addDate: chromeTimestampToUnix(item.date_added),
				lastModified: chromeTimestampToUnix(item.date_modified)
			};
			const meta = sanitizeRawAttributes(item.meta_info);
			if (meta) bm.rawAttributes = meta;
			nodes.push(bm);
			bookmarksCount++;
		}
	};
	const roots = parsed.roots || {};
	let rootOrder = 0;
	if (roots.bookmark_bar) walk(roots.bookmark_bar, ROOT_ID, rootOrder++, 0, "toolbar");
	if (roots.other) walk(roots.other, ROOT_ID, rootOrder++, 0, "other");
	if (roots.synced) walk(roots.synced, ROOT_ID, rootOrder++, 0, "mobile");
	return {
		nodes,
		icons: [],
		report: {
			sourceType: "chromium-json",
			totalNodes: nodes.length,
			bookmarksCount,
			foldersCount,
			separatorsCount: 0,
			iconsDeduplicated: 0,
			warnings: [{
				code: "CHROMIUM_JSON_DETECTED",
				messageRu: "Распознан внутренний JSON-файл закладок Chromium (Bookmarks). Преобразован в структуру приложения.",
				messageEn: "Detected internal Chromium Bookmarks JSON file. Converted into vault structure.",
				count: 1
			}, ...skippedDepthCount > 0 ? [{
				code: "DEPTH_LIMIT",
				messageRu: `Из-за ограничения глубины вложенности ${MAX_FOLDER_DEPTH} пропущено элементов.`,
				messageEn: `Items were skipped because the maximum folder depth is ${MAX_FOLDER_DEPTH}.`,
				count: skippedDepthCount
			}] : []],
			durationMs: Math.round(performance.now() - t0)
		}
	};
}
function analyzeExport(nodes, target) {
	const MAX_SAMPLES = 30;
	const tags = [];
	const keywords = [];
	const separators = [];
	const placeUrls = [];
	const fileUrls = [];
	const descriptions = [];
	const charsetOrIconUri = [];
	const duplicateUrls = [];
	const invalidOrEmptyUrls = [];
	let tagsCount = 0;
	let keywordsCount = 0;
	let separatorsCount = 0;
	let placeUrlsCount = 0;
	let fileUrlsCount = 0;
	let descriptionsCount = 0;
	let charsetOrIconUriCount = 0;
	let duplicateUrlsCount = 0;
	let invalidOrEmptyUrlsCount = 0;
	let totalBookmarks = 0;
	let totalFolders = 0;
	let totalSeparators = 0;
	const seenUrls = /* @__PURE__ */ new Set();
	for (const n of nodes) {
		if (n.type === "folder") {
			totalFolders++;
			if (n.description) {
				descriptionsCount++;
				if (descriptions.length < MAX_SAMPLES) descriptions.push({
					id: n.id,
					title: n.title,
					detail: n.description.slice(0, 80)
				});
			}
			continue;
		}
		if (n.type === "separator") {
			totalSeparators++;
			if (target === "chromium") {
				separatorsCount++;
				if (separators.length < MAX_SAMPLES) separators.push({
					id: n.id,
					title: n.title || "<HR>",
					detail: "<HR>"
				});
			}
			continue;
		}
		totalBookmarks++;
		if (n.tags && n.tags.length > 0 && target === "chromium") {
			tagsCount++;
			if (tags.length < MAX_SAMPLES) tags.push({
				id: n.id,
				title: n.title || n.url || "",
				detail: n.tags.join(", ")
			});
		}
		if (n.keyword && target === "chromium") {
			keywordsCount++;
			if (keywords.length < MAX_SAMPLES) keywords.push({
				id: n.id,
				title: n.title || n.url || "",
				detail: n.keyword
			});
		}
		if (n.description && target === "chromium") {
			descriptionsCount++;
			if (descriptions.length < MAX_SAMPLES) descriptions.push({
				id: n.id,
				title: n.title || n.url || "",
				detail: n.description.slice(0, 80)
			});
		}
		if ((n.charset || n.iconUri) && target === "chromium") {
			charsetOrIconUriCount++;
			if (charsetOrIconUri.length < MAX_SAMPLES) charsetOrIconUri.push({
				id: n.id,
				title: n.title || n.url || "",
				detail: [n.charset ? `CHARSET=${n.charset}` : "", n.iconUri ? "ICON_URI" : ""].filter(Boolean).join(", ")
			});
		}
		const url = (n.url || "").trim();
		if (!url) {
			invalidOrEmptyUrlsCount++;
			if (invalidOrEmptyUrls.length < MAX_SAMPLES) invalidOrEmptyUrls.push({
				id: n.id,
				title: n.title || "(без названия)",
				detail: "Empty URL"
			});
		} else {
			if (url.startsWith("place:") && target === "chromium") {
				placeUrlsCount++;
				if (placeUrls.length < MAX_SAMPLES) placeUrls.push({
					id: n.id,
					title: n.title,
					detail: url
				});
			} else if (url.startsWith("file://")) {
				fileUrlsCount++;
				if (fileUrls.length < MAX_SAMPLES) fileUrls.push({
					id: n.id,
					title: n.title,
					detail: url
				});
			}
			if (seenUrls.has(url)) {
				duplicateUrlsCount++;
				if (duplicateUrls.length < MAX_SAMPLES) duplicateUrls.push({
					id: n.id,
					title: n.title || url,
					detail: url
				});
			} else seenUrls.add(url);
		}
	}
	return {
		target,
		totalBookmarks,
		totalFolders,
		totalSeparators,
		tags: {
			count: tagsCount,
			samples: tags
		},
		keywords: {
			count: keywordsCount,
			samples: keywords
		},
		separators: {
			count: separatorsCount,
			samples: separators
		},
		placeUrls: {
			count: placeUrlsCount,
			samples: placeUrls
		},
		fileUrls: {
			count: fileUrlsCount,
			samples: fileUrls
		},
		descriptions: {
			count: descriptionsCount,
			samples: descriptions
		},
		charsetOrIconUri: {
			count: charsetOrIconUriCount,
			samples: charsetOrIconUri
		},
		duplicateUrls: {
			count: duplicateUrlsCount,
			samples: duplicateUrls
		},
		invalidOrEmptyUrls: {
			count: invalidOrEmptyUrlsCount,
			samples: invalidOrEmptyUrls
		},
		hasAnyConflicts: tagsCount > 0 || keywordsCount > 0 || separatorsCount > 0 || placeUrlsCount > 0 || fileUrlsCount > 0 || descriptionsCount > 0 || charsetOrIconUriCount > 0 || invalidOrEmptyUrlsCount > 0
	};
}
function serializeNetscapeHtml(requestId, nodes, icons, target, options) {
	const childrenMap = /* @__PURE__ */ new Map();
	for (const n of nodes) {
		const pid = n.parentId ?? "__root__";
		let arr = childrenMap.get(pid);
		if (!arr) {
			arr = [];
			childrenMap.set(pid, arr);
		}
		arr.push(n);
	}
	childrenMap.forEach((arr) => arr.sort((a, b) => a.order - b.order));
	const chunks = [
		"<!DOCTYPE NETSCAPE-Bookmark-file-1>\n",
		"<!-- This is an automatically generated file.\n",
		"     It will be read and overwritten.\n",
		"     DO NOT EDIT! -->\n",
		"<META HTTP-EQUIV=\"Content-Type\" CONTENT=\"text/html; charset=UTF-8\">\n",
		"<meta http-equiv=\"Content-Security-Policy\"\n",
		"      content=\"default-src 'self'; script-src 'none'; img-src data: *; object-src 'none'\"></meta>\n",
		"<TITLE>Bookmarks</TITLE>\n",
		`<H1>${target === "firefox" ? "Bookmarks Menu" : "Bookmarks"}</H1>\n\n`,
		"<DL><p>\n"
	];
	let processed = 0;
	const total = nodes.length || 1;
	let pendingSeparatorPrefix = "";
	const seenExportUrls = /* @__PURE__ */ new Set();
	let skippedElements = 0;
	const countSkippedDescendants = (parentId) => {
		const stack = [...childrenMap.get(parentId) || []];
		const seen = /* @__PURE__ */ new Set();
		let count = 0;
		while (stack.length > 0) {
			const node = stack.pop();
			if (seen.has(node.id)) continue;
			seen.add(node.id);
			count += 1;
			if (node.type === "folder") {
				const childNodes = childrenMap.get(node.id);
				if (childNodes) stack.push(...childNodes);
			}
		}
		return count;
	};
	const visitedFolders = /* @__PURE__ */ new Set();
	const emitFolder = (parentId, depth) => {
		if (depth > MAX_FOLDER_DEPTH) {
			skippedElements += countSkippedDescendants(parentId);
			return;
		}
		if (visitedFolders.has(parentId)) return;
		visitedFolders.add(parentId);
		const indent = "    ".repeat(depth);
		const list = childrenMap.get(parentId);
		if (!list) return;
		for (const node of list) {
			processed++;
			if (processed % 2500 === 0) workerSelf.postMessage({
				requestId,
				type: "PROGRESS",
				percent: Math.min(98, Math.round(processed / total * 95)),
				processed
			});
			if (node.type === "separator") {
				if (target === "firefox" || options.separatorsStrategy === "keep-raw") pendingSeparatorPrefix = `${indent}<HR>`;
				else if (options.separatorsStrategy === "convert-folder") chunks.push(`${indent}<DT><H3>──────────</H3>\n${indent}<DL><p>\n${indent}</DL><p>\n`);
				continue;
			}
			const prefix = pendingSeparatorPrefix ? `${pendingSeparatorPrefix}    ` : indent;
			pendingSeparatorPrefix = "";
			if (node.type === "folder") {
				const attrs = [];
				if (node.addDate !== void 0) attrs.push(`ADD_DATE="${node.addDate}"`);
				if (node.lastModified !== void 0) attrs.push(`LAST_MODIFIED="${node.lastModified}"`);
				if (node.folderRole === "toolbar") attrs.push("PERSONAL_TOOLBAR_FOLDER=\"true\"");
				if (node.rawAttributes) for (const [k, v] of Object.entries(node.rawAttributes)) {
					if (k === "PERSONAL_TOOLBAR_FOLDER" && node.folderRole === "toolbar") continue;
					attrs.push(`${k}="${escapeHtmlAttr(v)}"`);
				}
				const attrStr = attrs.length ? ` ${attrs.join(" ")}` : "";
				chunks.push(`${prefix}<DT><H3${attrStr}>${escapeHtmlText(node.title)}</H3>\n`);
				if (node.description && (target === "firefox" || options.descriptionsStrategy === "keep")) chunks.push(`${indent}<DD>${escapeHtmlText(node.description)}\n`);
				chunks.push(`${indent}<DL><p>\n`);
				emitFolder(node.id, depth + 1);
				chunks.push(`${indent}</DL><p>\n`);
				continue;
			}
			const url = (node.url || "").trim();
			if (!url && options.invalidUrlsStrategy === "omit") continue;
			if (url.startsWith("place:") && target === "chromium" && options.placeUrlsStrategy === "omit") continue;
			if (url.startsWith("file://") && options.fileUrlsStrategy === "omit") continue;
			if (url && options.duplicateUrlsStrategy === "deduplicate") {
				if (seenExportUrls.has(url)) continue;
				seenExportUrls.add(url);
			}
			let displayTitle = node.title || "";
			const attrs = [`HREF="${escapeHtmlAttr(node.url || "")}"`];
			if (node.addDate !== void 0) attrs.push(`ADD_DATE="${node.addDate}"`);
			if (node.lastModified !== void 0) attrs.push(`LAST_MODIFIED="${node.lastModified}"`);
			if (node.charset && (target === "firefox" || options.metaStrategy === "keep-raw")) attrs.push(`LAST_CHARSET="${escapeHtmlAttr(node.charset)}"`);
			if (node.iconUri && (target === "firefox" || options.metaStrategy === "keep-raw")) attrs.push(`ICON_URI="${escapeHtmlAttr(node.iconUri)}"`);
			if (node.iconHash && icons[node.iconHash]) attrs.push(`ICON="${escapeHtmlAttr(icons[node.iconHash])}"`);
			if (node.extraIcons && target === "firefox") for (const extra of node.extraIcons) attrs.push(`ICON="${escapeHtmlAttr(extra)}"`);
			if (node.tags && node.tags.length > 0) {
				if (target === "firefox" || options.tagsStrategy === "keep-raw") attrs.push(`TAGS="${escapeHtmlAttr(node.tags.join(","))}"`);
				else if (options.tagsStrategy === "append-to-title") displayTitle = `${displayTitle} [${node.tags.join(", ")}]`.trim();
			}
			if (node.keyword) {
				if (target === "firefox" || options.keywordsStrategy === "keep-raw") attrs.push(`SHORTCUTURL="${escapeHtmlAttr(node.keyword)}"`);
				else if (options.keywordsStrategy === "append-to-title") displayTitle = `${displayTitle} (kw: ${node.keyword})`.trim();
			}
			if (node.rawAttributes) for (const [k, v] of Object.entries(node.rawAttributes)) attrs.push(`${k}="${escapeHtmlAttr(v)}"`);
			chunks.push(`${prefix}<DT><A ${attrs.join(" ")}>${escapeHtmlText(displayTitle)}</A>\n`);
			if (node.description && (target === "firefox" || options.descriptionsStrategy === "keep")) chunks.push(`${indent}<DD>${escapeHtmlText(node.description)}\n`);
		}
		if (pendingSeparatorPrefix) {
			chunks.push(`${pendingSeparatorPrefix}\n`);
			pendingSeparatorPrefix = "";
		}
	};
	emitFolder(ROOT_ID, 1);
	chunks.push("</DL><p>\n");
	return {
		html: chunks.join(""),
		skippedElements
	};
}
workerSelf.onmessage = async (e) => {
	const req = e.data;
	try {
		if (req.action === "PARSE_FILE") {
			const rawText = req.file ? await req.file.text() : req.text || "";
			if (rawText.trimStart().startsWith("{")) {
				const obj = JSON.parse(rawText);
				if (obj.format === "markvault-backup" && Array.isArray(obj.nodes)) {
					if (obj.version !== 1) throw new Error(`Unsupported backup version: ${String(obj.version)}.`);
					const safeNodes = sanitizeBackupNodes(obj.nodes);
					const safeIcons = sanitizeBackupIcons(obj.icons);
					const safeSettings = obj.settings ? sanitizeSettings(obj.settings) : void 0;
					let bookmarksCount = 0;
					let foldersCount = 0;
					let separatorsCount = 0;
					for (const n of safeNodes) if (n.type === "bookmark") bookmarksCount++;
					else if (n.type === "folder") foldersCount++;
					else if (n.type === "separator") separatorsCount++;
					workerSelf.postMessage({
						requestId: req.requestId,
						type: "PARSE_RESULT",
						nodes: safeNodes,
						icons: safeIcons,
						restoredSettings: safeSettings,
						report: {
							sourceType: "backup-json",
							totalNodes: safeNodes.length,
							bookmarksCount,
							foldersCount,
							separatorsCount,
							iconsDeduplicated: safeIcons.length,
							warnings: [],
							durationMs: 1
						}
					});
					return;
				}
				if (obj.roots) {
					const res = parseChromiumJson(rawText);
					workerSelf.postMessage({
						requestId: req.requestId,
						type: "PARSE_RESULT",
						...res
					});
					return;
				}
			}
			const res = parseNetscapeHtml(req.requestId, rawText);
			workerSelf.postMessage({
				requestId: req.requestId,
				type: "PARSE_RESULT",
				...res
			});
			return;
		}
		if (req.action === "ANALYZE_EXPORT") {
			const report = analyzeExport(req.nodes, req.target);
			workerSelf.postMessage({
				requestId: req.requestId,
				type: "ANALYZE_RESULT",
				report
			});
			return;
		}
		if (req.action === "SERIALIZE_EXPORT") {
			const result = serializeNetscapeHtml(req.requestId, req.nodes, req.icons, req.target, req.options);
			workerSelf.postMessage({
				requestId: req.requestId,
				type: "EXPORT_RESULT",
				html: result.html,
				skippedElements: result.skippedElements
			});
			return;
		}
		if (req.action === "BUILD_BACKUP") {
			const archive = {
				format: "markvault-backup",
				version: 1,
				exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
				settings: req.settings,
				nodes: req.nodes,
				icons: req.icons
			};
			workerSelf.postMessage({
				requestId: req.requestId,
				type: "BACKUP_RESULT",
				json: JSON.stringify(archive)
			});
			return;
		}
	} catch (err) {
		workerSelf.postMessage({
			requestId: req.requestId,
			type: "ERROR",
			message: err instanceof Error ? err.message : String(err)
		});
	}
};
