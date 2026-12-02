import Capacitor
import StoreKit

/// The coin packs of the shop, bought with StoreKit 2. This plugin only buys: it hands the app Apple's signed transaction,
/// and the app sends it to our server, which checks Apple's signature and adds the coins. A transaction is finished (told to
/// Apple as "handled") only after the server has paid, so a purchase that was cut off is offered again at the next start.
@objc(CoinStorePlugin)
public class CoinStorePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CoinStorePlugin"
    public let jsName = "CoinStore"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "products", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unfinished", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finish", returnType: CAPPluginReturnPromise)
    ]

    private var waiting: [UInt64: Transaction] = [:]
    private var updates: Task<Void, Never>?

    override public func load() {
        // Purchases that complete outside a purchase() call (Ask to Buy approved later, a renewal-like retry).
        updates = Task.detached { [weak self] in
            for await result in Transaction.updates {
                guard case .verified(let transaction) = result else { continue }
                await self?.remember(transaction)
                self?.notifyListeners("transaction", data: Self.describe(transaction, jws: result.jwsRepresentation))
            }
        }
    }

    deinit { updates?.cancel() }

    private func remember(_ transaction: Transaction) {
        waiting[transaction.id] = transaction
    }

    private static func describe(_ transaction: Transaction, jws: String) -> [String: Any] {
        ["transactionId": String(transaction.id), "productId": transaction.productID, "signedTransaction": jws]
    }

    @objc func products(_ call: CAPPluginCall) {
        let ids = call.getArray("ids", String.self) ?? []
        Task {
            do {
                let found = try await Product.products(for: ids)
                call.resolve(["products": found.map { ["id": $0.id, "price": $0.displayPrice] }])
            } catch {
                call.reject("products failed", "unavailable", error)
            }
        }
    }

    /// `accountToken` is a UUID the server works out from the player's id; it rides on the purchase so the server can tell
    /// whose it is.
    @objc func purchase(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let token = call.getString("accountToken").flatMap(UUID.init(uuidString:)) else {
            call.reject("id and accountToken are needed", "bad-request")
            return
        }
        Task {
            do {
                guard let product = try await Product.products(for: [id]).first else {
                    call.reject("no such product", "unknown-product")
                    return
                }
                let result = try await product.purchase(options: [.appAccountToken(token)])
                switch result {
                case .success(let verification):
                    guard case .verified(let transaction) = verification else {
                        call.reject("the purchase could not be verified", "not-verified")
                        return
                    }
                    self.remember(transaction)
                    var data = Self.describe(transaction, jws: verification.jwsRepresentation)
                    data["status"] = "success"
                    call.resolve(data)
                case .userCancelled:
                    call.resolve(["status": "cancelled"])
                case .pending:
                    call.resolve(["status": "pending"])
                @unknown default:
                    call.resolve(["status": "failed"])
                }
            } catch {
                call.reject("purchase failed", "failed", error)
            }
        }
    }

    /// Purchases Apple still has as not handled: paid for, but our server has not been told or has not answered yet.
    @objc func unfinished(_ call: CAPPluginCall) {
        Task {
            var items: [[String: Any]] = []
            for await result in Transaction.unfinished {
                guard case .verified(let transaction) = result else { continue }
                self.remember(transaction)
                items.append(Self.describe(transaction, jws: result.jwsRepresentation))
            }
            call.resolve(["transactions": items])
        }
    }

    @objc func finish(_ call: CAPPluginCall) {
        guard let text = call.getString("transactionId"), let id = UInt64(text) else {
            call.reject("transactionId is needed", "bad-request")
            return
        }
        Task {
            if let transaction = self.waiting.removeValue(forKey: id) {
                await transaction.finish()
            }
            call.resolve()
        }
    }
}
