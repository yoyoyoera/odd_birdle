package com.yoyoyo.oddbirdle;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;

/**
 * The coin packs of the shop, bought with Google Play Billing. This plugin only buys: it hands the app Play's purchase
 * token, and the app sends it to our server, which asks Google Play about it, adds the coins and then consumes the purchase
 * (so the same pack can be bought again). A purchase that was cut off is still held by Play and comes back from unfinished().
 */
@CapacitorPlugin(name = "CoinStore")
public class CoinStorePlugin extends Plugin {
    private BillingClient client;
    private PluginCall buying;

    private interface Ready {
        void run(BillingClient client);
    }

    /** Runs `then` once Play Billing is connected (connecting first if it is not). */
    private void whenReady(PluginCall call, Ready then) {
        if (client == null) {
            client = BillingClient.newBuilder(getContext())
                .setListener((result, purchases) -> onPurchases(result, purchases))
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .build();
        }
        if (client.isReady()) {
            then.run(client);
            return;
        }
        client.startConnection(new com.android.billingclient.api.BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult result) {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) then.run(client);
                else call.reject("billing unavailable", "unavailable");
            }

            @Override
            public void onBillingServiceDisconnected() {
                // Connected again the next time something is asked.
            }
        });
    }

    private static JSObject describe(Purchase purchase, String status) {
        JSObject data = new JSObject();
        if (status != null) data.put("status", status);
        data.put("productId", purchase.getProducts().isEmpty() ? "" : purchase.getProducts().get(0));
        data.put("purchaseToken", purchase.getPurchaseToken());
        data.put("transactionId", purchase.getOrderId() == null ? purchase.getPurchaseToken() : purchase.getOrderId());
        return data;
    }

    private void withProducts(List<String> ids, PluginCall call, java.util.function.Consumer<List<ProductDetails>> then) {
        List<QueryProductDetailsParams.Product> products = new ArrayList<>();
        for (String id : ids) {
            products.add(QueryProductDetailsParams.Product.newBuilder().setProductId(id).setProductType(BillingClient.ProductType.INAPP).build());
        }
        whenReady(call, billing -> billing.queryProductDetailsAsync(
            QueryProductDetailsParams.newBuilder().setProductList(products).build(),
            (result, details) -> {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) then.accept(details.getProductDetailsList());
                else call.reject("products failed", "unavailable");
            }));
    }

    @PluginMethod
    public void products(PluginCall call) {
        List<String> ids = new ArrayList<>();
        try {
            JSArray array = call.getArray("ids");
            for (int i = 0; i < array.length(); i++) ids.add(array.getString(i));
        } catch (Exception error) {
            call.reject("ids are needed", "bad-request");
            return;
        }
        withProducts(ids, call, details -> {
            JSArray found = new JSArray();
            for (ProductDetails item : details) {
                ProductDetails.OneTimePurchaseOfferDetails offer = item.getOneTimePurchaseOfferDetails();
                if (offer == null) continue;
                JSObject entry = new JSObject();
                entry.put("id", item.getProductId());
                entry.put("price", offer.getFormattedPrice());
                found.put(entry);
            }
            JSObject data = new JSObject();
            data.put("products", found);
            call.resolve(data);
        });
    }

    /** `accountId` is a hash of the player's id; it rides on the purchase so the server can tell whose it is. */
    @PluginMethod
    public void purchase(PluginCall call) {
        String id = call.getString("id");
        String accountId = call.getString("accountId");
        if (id == null || accountId == null || getActivity() == null) {
            call.reject("id and accountId are needed", "bad-request");
            return;
        }
        List<String> ids = new ArrayList<>();
        ids.add(id);
        withProducts(ids, call, details -> {
            if (details.isEmpty()) {
                call.reject("no such product", "unknown-product");
                return;
            }
            buying = call;
            BillingFlowParams.ProductDetailsParams item = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(details.get(0)).build();
            BillingFlowParams flow = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(java.util.Collections.singletonList(item))
                .setObfuscatedAccountId(accountId)
                .build();
            getActivity().runOnUiThread(() -> {
                BillingResult started = client.launchBillingFlow(getActivity(), flow);
                if (started.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    buying = null;
                    call.reject("could not start the purchase", "failed");
                }
            });
        });
    }

    private void onPurchases(BillingResult result, List<Purchase> purchases) {
        PluginCall call = buying;
        buying = null;
        int code = result.getResponseCode();
        if (call == null) return;
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            JSObject data = new JSObject();
            data.put("status", "cancelled");
            call.resolve(data);
            return;
        }
        if (code != BillingClient.BillingResponseCode.OK || purchases == null || purchases.isEmpty()) {
            call.reject("purchase failed", "failed");
            return;
        }
        Purchase purchase = purchases.get(0);
        if (purchase.getPurchaseState() == Purchase.PurchaseState.PENDING) {
            JSObject data = new JSObject();
            data.put("status", "pending");
            call.resolve(data);
            return;
        }
        call.resolve(describe(purchase, "success"));
    }

    /** Purchases Play still holds as not consumed: paid for, but our server has not paid the coins yet. */
    @PluginMethod
    public void unfinished(PluginCall call) {
        whenReady(call, billing -> billing.queryPurchasesAsync(
            QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
            (result, purchases) -> {
                JSArray found = new JSArray();
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    for (Purchase purchase : purchases) {
                        if (purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED) found.put(describe(purchase, null));
                    }
                }
                JSObject data = new JSObject();
                data.put("transactions", found);
                call.resolve(data);
            }));
    }

    /** Our server consumes the purchase itself once it has paid, so there is nothing left to do here. */
    @PluginMethod
    public void finish(PluginCall call) {
        call.resolve();
    }
}
