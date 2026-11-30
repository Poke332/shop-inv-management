import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  StyleSheet,
  StatusBar,
} from "react-native";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../context/AuthContext";
import { API_URL } from "../../config";
import { BOTTOM_NAV_HEIGHT } from "../../components/BottomNav";
import { TOP_BAR_HEIGHT } from "../../components/TopBar";
import { SkeletonOrderCard } from "../../components/Skeleton";

function formatPrice(value) {
  return "Rp " + Number(value || 0).toLocaleString("id-ID");
}

// The backend ships pre-formatted display dates ("21/11/2026, 10:30" —
// en-GB, Asia/Jakarta) rather than ISO strings. That shape only parses on
// V8-family engines; on Hermes/mobile it becomes an Invalid Date, which is
// what surfaced on the orders page. Parse both shapes explicitly so every
// engine gets a valid date.
function formatDate(input) {
  if (!input) return "—";
  const opts = {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  };
  const asIso = new Date(input);
  if (!Number.isNaN(asIso.getTime())) {
    return asIso.toLocaleDateString("id-ID", opts);
  }
  // "dd/MM/yyyy, hh:mm" (the backend displayDate shape) — reconstruct by
  // parts instead of relying on engine-specific string parsing.
  const parts = String(input).match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s*,?\s*(\d{1,2}):(\d{2})/
  );
  if (parts) {
    const parsed = new Date(
      Number(parts[3]),
      Number(parts[2]) - 1,
      Number(parts[1]),
      Number(parts[4]),
      Number(parts[5])
    );
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString("id-ID", opts);
    }
  }
  // Last resort: show the value as-is rather than an Invalid Date.
  return String(input);
}

function getStatusStyle(status) {
  switch (status?.toLowerCase()) {
    case "pending":
      return { bg: "#FEF3C7", text: "#92400E", label: "Pending" };
    case "processing":
      return { bg: "#DBEAFE", text: "#1E40AF", label: "Processing" };
    case "shipped":
      return { bg: "#EDE9FE", text: "#5B21B6", label: "Shipped" };
    case "delivered":
      return { bg: "#D1FAE5", text: "#065F46", label: "Delivered" };
    default:
      return { bg: "#F3F4F6", text: "#4B5563", label: status || "Unknown" };
  }
}

export default function MyOrdersScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { token, isAuthenticated } = useAuth();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  async function fetchOrders() {
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/orders/mine`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error("Server returned status " + response.status);
      }

      const data = await response.json();
      setOrders(Array.isArray(data) ? data : []);
      setError(null);
    } catch {
      setError("Failed to load orders");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    fetchOrders();
  }, [token]);

  function handleRefresh() {
    setRefreshing(true);
    fetchOrders();
  }

  // Not signed in state
  if (!isAuthenticated) {
    return (
      <View style={styles.centerContainer}>
        <StatusBar barStyle="dark-content" backgroundColor="#FAF9F6" />
        <Feather name="lock" size={48} color="#888C7F" style={styles.emptyIcon} />
        <Text style={styles.emptyTitle}>Sign In to View Orders</Text>
        <Text style={styles.emptySubtitle}>
          Please sign in to track and view your order history.
        </Text>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => router.push("/login")}
        >
          <Text style={styles.primaryButtonText}>Sign In</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Loading state
  if (loading && !refreshing) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#FAF9F6" />
        <ScrollView
          contentContainerStyle={[
            styles.listContent,
            {
              paddingTop: TOP_BAR_HEIGHT + insets.top + 16,
              paddingBottom: 32 + BOTTOM_NAV_HEIGHT + insets.bottom,
            },
          ]}
        >
          <SkeletonOrderCard />
          <SkeletonOrderCard />
          <SkeletonOrderCard />
        </ScrollView>
      </View>
    );
  }

  // Error state
  if (error && orders.length === 0) {
    return (
      <View style={styles.centerContainer}>
        <StatusBar barStyle="dark-content" backgroundColor="#FAF9F6" />
        <Feather name="alert-circle" size={48} color="#DC2626" style={styles.emptyIcon} />
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.primaryButton} onPress={fetchOrders}>
          <Text style={styles.primaryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Empty state
  if (orders.length === 0) {
    return (
      <View style={styles.centerContainer}>
        <StatusBar barStyle="dark-content" backgroundColor="#FAF9F6" />
        <Feather name="box" size={48} color="#888C7F" style={styles.emptyIcon} />
        <Text style={styles.emptyTitle}>No Orders Placed Yet</Text>
        <Text style={styles.emptySubtitle}>
          Explore our store and place your first order today!
        </Text>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => router.replace("/")}
        >
          <Text style={styles.primaryButtonText}>Start Shopping</Text>
        </TouchableOpacity>
      </View>
    );
  }

  function renderOrderItem({ item }) {
    const statusCfg = getStatusStyle(item.status);
    const lines = item.lines || [];

    return (
      <View style={styles.orderCard}>
        {/* Card Header: Reference & Status */}
        <View style={styles.orderHeader}>
          <View style={styles.orderHeaderLeft}>
            <Text style={styles.orderRef} numberOfLines={1} ellipsizeMode="tail">
              {item.reference || `#${item.id}`}
            </Text>
            <Text style={styles.orderDate}>{formatDate(item.createdAt)}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusCfg.bg }]}>
            <Text style={[styles.statusBadgeText, { color: statusCfg.text }]}>
              {statusCfg.label}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        {/* Order Lines */}
        <View style={styles.linesContainer}>
          {lines.map((line, idx) => (
            <View key={idx} style={styles.lineRow}>
              <Text style={styles.lineName} numberOfLines={1}>
                {line.productName || line.name || `Item ${idx + 1}`}
              </Text>
              <Text style={styles.lineQty}>× {line.qty}</Text>
              <Text style={styles.lineAmount}>
                {formatPrice(line.amount || line.unitPrice * line.qty)}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.divider} />

        {/* Card Footer: Total */}
        <View style={styles.orderFooter}>
          <Text style={styles.totalLabel}>Total Payment</Text>
          <Text style={styles.totalAmount}>{formatPrice(item.total)}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FAF9F6" />
      <FlatList
        data={orders}
        keyExtractor={(item) => String(item.id || item.reference)}
        renderItem={renderOrderItem}
        contentContainerStyle={[
          styles.listContent,
          // Keep the order list clear of the pinned top bar and the
          // pinned bottom nav bar
          {
            paddingTop: TOP_BAR_HEIGHT + insets.top + 16,
            paddingBottom: 32 + BOTTOM_NAV_HEIGHT + insets.bottom,
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={["#E05326"]}
            tintColor="#E05326"
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAF9F6",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  centerContainer: {
    flex: 1,
    backgroundColor: "#FAF9F6",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  emptyIcon: {
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#181A15",
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: "#888C7F",
    textAlign: "center",
    marginBottom: 20,
  },
  errorText: {
    fontSize: 15,
    color: "#DC2626",
    textAlign: "center",
    marginBottom: 16,
  },
  primaryButton: {
    backgroundColor: "#E05326",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  orderCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#EAE7DF",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  orderHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  // The reference column may shrink (the reference ellipsizes) so the
  // status chip on the right keeps its full width on narrow screens.
  orderHeaderLeft: {
    flexShrink: 1,
  },
  orderRef: {
    fontSize: 15,
    fontWeight: "700",
    color: "#181A15",
  },
  orderDate: {
    fontSize: 12,
    color: "#888C7F",
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    // Never compress: the chip keeps its natural width, the reference
    // column absorbs any space shortage instead (clipping the chip is
    // what this fixes).
    flexShrink: 0,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  divider: {
    height: 1,
    backgroundColor: "#F2F2EB",
    marginVertical: 12,
  },
  linesContainer: {
    gap: 8,
  },
  lineRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  lineName: {
    flex: 1,
    fontSize: 13,
    color: "#4A4D43",
    marginRight: 8,
  },
  lineQty: {
    fontSize: 12,
    color: "#888C7F",
    marginRight: 12,
  },
  lineAmount: {
    fontSize: 13,
    fontWeight: "600",
    color: "#181A15",
  },
  orderFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  totalLabel: {
    fontSize: 14,
    color: "#4A4D43",
    fontWeight: "500",
  },
  totalAmount: {
    fontSize: 16,
    fontWeight: "800",
    color: "#E05326",
  },
});

