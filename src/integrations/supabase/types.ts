export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      banners: {
        Row: {
          created_at: string
          id: string
          image_url: string
          is_active: boolean
          link: string | null
          sort_order: number
          title: string
        }
        Insert: {
          created_at?: string
          id?: string
          image_url: string
          is_active?: boolean
          link?: string | null
          sort_order?: number
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string
          is_active?: boolean
          link?: string | null
          sort_order?: number
          title?: string
        }
        Relationships: []
      }
      commission_notifications: {
        Row: {
          commission_amount: number
          created_at: string | null
          id: string
          order_id: string | null
          processed: boolean | null
          reseller_email: string | null
          reseller_id: string
          reseller_name: string | null
        }
        Insert: {
          commission_amount: number
          created_at?: string | null
          id?: string
          order_id?: string | null
          processed?: boolean | null
          reseller_email?: string | null
          reseller_id: string
          reseller_name?: string | null
        }
        Update: {
          commission_amount?: number
          created_at?: string | null
          id?: string
          order_id?: string | null
          processed?: boolean | null
          reseller_email?: string | null
          reseller_id?: string
          reseller_name?: string | null
        }
        Relationships: []
      }
      coupons: {
        Row: {
          code: string
          created_at: string
          discount_type: string
          expires_at: string | null
          id: string
          is_active: boolean
          min_order: number
          value: number
        }
        Insert: {
          code: string
          created_at?: string
          discount_type?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          min_order?: number
          value: number
        }
        Update: {
          code?: string
          created_at?: string
          discount_type?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          min_order?: number
          value?: number
        }
        Relationships: []
      }
      external_clicks: {
        Row: {
          created_at: string
          device_type: string | null
          id: string
          product_id: string | null
          referrer: string | null
          source_platform: string | null
        }
        Insert: {
          created_at?: string
          device_type?: string | null
          id?: string
          product_id?: string | null
          referrer?: string | null
          source_platform?: string | null
        }
        Update: {
          created_at?: string
          device_type?: string | null
          id?: string
          product_id?: string | null
          referrer?: string | null
          source_platform?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "external_clicks_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_platforms: {
        Row: {
          affiliate_enabled: boolean
          api_enabled: boolean
          created_at: string
          default_button_text: string | null
          domain: string
          feed_enabled: boolean
          id: string
          is_active: boolean
          logo_url: string | null
          manual_enabled: boolean
          metadata_enabled: boolean
          name: string
        }
        Insert: {
          affiliate_enabled?: boolean
          api_enabled?: boolean
          created_at?: string
          default_button_text?: string | null
          domain: string
          feed_enabled?: boolean
          id?: string
          is_active?: boolean
          logo_url?: string | null
          manual_enabled?: boolean
          metadata_enabled?: boolean
          name: string
        }
        Update: {
          affiliate_enabled?: boolean
          api_enabled?: boolean
          created_at?: string
          default_button_text?: string | null
          domain?: string
          feed_enabled?: boolean
          id?: string
          is_active?: boolean
          logo_url?: string | null
          manual_enabled?: boolean
          metadata_enabled?: boolean
          name?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          link: string | null
          message: string | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          message?: string | null
          title: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          message?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          order_id: string
          price: number
          product_id: string | null
          product_name: string
          quantity: number
          selected_size: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          order_id: string
          price?: number
          product_id?: string | null
          product_name: string
          quantity?: number
          selected_size?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          order_id?: string
          price?: number
          product_id?: string | null
          product_name?: string
          quantity?: number
          selected_size?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          address: string
          city: string
          created_at: string
          delivery_charge: number
          discount: number
          full_name: string
          id: string
          order_status: string
          payment_amount: number | null
          payment_method: string
          payment_note: string | null
          payment_proof: string | null
          payment_rejected_reason: string | null
          payment_sender_number: string | null
          payment_status: string
          payment_txn_id: string | null
          payment_verified_at: string | null
          payment_verified_by: string | null
          phone: string
          referral_code: string | null
          subtotal: number
          total: number
          tracking_id: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          address: string
          city: string
          created_at?: string
          delivery_charge?: number
          discount?: number
          full_name: string
          id?: string
          order_status?: string
          payment_amount?: number | null
          payment_method: string
          payment_note?: string | null
          payment_proof?: string | null
          payment_rejected_reason?: string | null
          payment_sender_number?: string | null
          payment_status?: string
          payment_txn_id?: string | null
          payment_verified_at?: string | null
          payment_verified_by?: string | null
          phone: string
          referral_code?: string | null
          subtotal?: number
          total?: number
          tracking_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          address?: string
          city?: string
          created_at?: string
          delivery_charge?: number
          discount?: number
          full_name?: string
          id?: string
          order_status?: string
          payment_amount?: number | null
          payment_method?: string
          payment_note?: string | null
          payment_proof?: string | null
          payment_rejected_reason?: string | null
          payment_sender_number?: string | null
          payment_status?: string
          payment_txn_id?: string | null
          payment_verified_at?: string | null
          payment_verified_by?: string | null
          phone?: string
          referral_code?: string | null
          subtotal?: number
          total?: number
          tracking_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      payment_audit_logs: {
        Row: {
          action: string
          admin_id: string
          admin_name: string | null
          created_at: string
          id: string
          note: string | null
          order_id: string
        }
        Insert: {
          action: string
          admin_id: string
          admin_name?: string | null
          created_at?: string
          id?: string
          note?: string | null
          order_id: string
        }
        Update: {
          action?: string
          admin_id?: string
          admin_name?: string | null
          created_at?: string
          id?: string
          note?: string | null
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_audit_logs_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          affiliate_url: string | null
          base_price: number | null
          brand: string | null
          button_text: string | null
          canonical_url: string | null
          category: string
          created_at: string
          description: string | null
          discount_price: number | null
          external_category: string | null
          external_currency: string | null
          external_price: number | null
          external_product_id: string | null
          external_seller: string | null
          id: string
          images: string[] | null
          import_method: string | null
          import_status: string | null
          imported_at: string | null
          last_synced_at: string | null
          name: string
          price: number
          product_type: string
          rating: number | null
          reseller_id: string | null
          review_count: number | null
          shop_name: string | null
          sizes: string[] | null
          sku: string | null
          slug: string
          source_domain: string | null
          source_platform: string | null
          source_url: string | null
          stock: number
          updated_at: string
          variations: Json
        }
        Insert: {
          affiliate_url?: string | null
          base_price?: number | null
          brand?: string | null
          button_text?: string | null
          canonical_url?: string | null
          category: string
          created_at?: string
          description?: string | null
          discount_price?: number | null
          external_category?: string | null
          external_currency?: string | null
          external_price?: number | null
          external_product_id?: string | null
          external_seller?: string | null
          id?: string
          images?: string[] | null
          import_method?: string | null
          import_status?: string | null
          imported_at?: string | null
          last_synced_at?: string | null
          name: string
          price?: number
          product_type?: string
          rating?: number | null
          reseller_id?: string | null
          review_count?: number | null
          shop_name?: string | null
          sizes?: string[] | null
          sku?: string | null
          slug: string
          source_domain?: string | null
          source_platform?: string | null
          source_url?: string | null
          stock?: number
          updated_at?: string
          variations?: Json
        }
        Update: {
          affiliate_url?: string | null
          base_price?: number | null
          brand?: string | null
          button_text?: string | null
          canonical_url?: string | null
          category?: string
          created_at?: string
          description?: string | null
          discount_price?: number | null
          external_category?: string | null
          external_currency?: string | null
          external_price?: number | null
          external_product_id?: string | null
          external_seller?: string | null
          id?: string
          images?: string[] | null
          import_method?: string | null
          import_status?: string | null
          imported_at?: string | null
          last_synced_at?: string | null
          name?: string
          price?: number
          product_type?: string
          rating?: number | null
          reseller_id?: string | null
          review_count?: number | null
          shop_name?: string | null
          sizes?: string[] | null
          sku?: string | null
          slug?: string
          source_domain?: string | null
          source_platform?: string | null
          source_url?: string | null
          stock?: number
          updated_at?: string
          variations?: Json
        }
        Relationships: []
      }
      profiles: {
        Row: {
          address: string | null
          area: string | null
          avatar_url: string | null
          created_at: string
          date_of_birth: string | null
          district: string | null
          division: string | null
          full_name: string | null
          gender: string | null
          id: string
          phone: string | null
          postal_code: string | null
          shop_name: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          address?: string | null
          area?: string | null
          avatar_url?: string | null
          created_at?: string
          date_of_birth?: string | null
          district?: string | null
          division?: string | null
          full_name?: string | null
          gender?: string | null
          id?: string
          phone?: string | null
          postal_code?: string | null
          shop_name?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string | null
          area?: string | null
          avatar_url?: string | null
          created_at?: string
          date_of_birth?: string | null
          district?: string | null
          division?: string | null
          full_name?: string | null
          gender?: string | null
          id?: string
          phone?: string | null
          postal_code?: string | null
          shop_name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      report_shares: {
        Row: {
          created_at: string
          expires_at: string | null
          file_path: string
          filename: string
          id: string
          max_views: number | null
          mime_type: string
          password_hash: string | null
          revoked: boolean
          title: string | null
          token: string
          user_id: string
          view_count: number
        }
        Insert: {
          created_at?: string
          expires_at?: string | null
          file_path: string
          filename: string
          id?: string
          max_views?: number | null
          mime_type: string
          password_hash?: string | null
          revoked?: boolean
          title?: string | null
          token: string
          user_id: string
          view_count?: number
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          file_path?: string
          filename?: string
          id?: string
          max_views?: number | null
          mime_type?: string
          password_hash?: string | null
          revoked?: boolean
          title?: string | null
          token?: string
          user_id?: string
          view_count?: number
        }
        Relationships: []
      }
      reseller_commissions: {
        Row: {
          commission_amount: number
          created_at: string
          id: string
          order_id: string | null
          reseller_id: string
        }
        Insert: {
          commission_amount?: number
          created_at?: string
          id?: string
          order_id?: string | null
          reseller_id: string
        }
        Update: {
          commission_amount?: number
          created_at?: string
          id?: string
          order_id?: string | null
          reseller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reseller_commissions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_credits: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          note: string | null
          reseller_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          reseller_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          reseller_id?: string
        }
        Relationships: []
      }
      reseller_registrations: {
        Row: {
          admin_notes: string | null
          created_at: string
          id: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          admin_notes?: string | null
          created_at?: string
          id?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          created_at?: string
          id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reseller_withdrawals: {
        Row: {
          amount: number
          id: string
          payment_details: string | null
          payment_method: string | null
          processed_at: string | null
          requested_at: string
          reseller_id: string
          status: string
          transaction_id: string | null
        }
        Insert: {
          amount: number
          id?: string
          payment_details?: string | null
          payment_method?: string | null
          processed_at?: string | null
          requested_at?: string
          reseller_id: string
          status?: string
          transaction_id?: string | null
        }
        Update: {
          amount?: number
          id?: string
          payment_details?: string | null
          payment_method?: string | null
          processed_at?: string | null
          requested_at?: string
          reseller_id?: string
          status?: string
          transaction_id?: string | null
        }
        Relationships: []
      }
      reviews: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          images: string[]
          product_id: string
          rating: number
          user_id: string | null
          user_name: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          images?: string[]
          product_id: string
          rating: number
          user_id?: string | null
          user_name: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          images?: string[]
          product_id?: string
          rating?: number
          user_id?: string | null
          user_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_addresses: {
        Row: {
          address: string
          area: string | null
          created_at: string
          district: string | null
          division: string | null
          full_name: string
          id: string
          is_default: boolean
          label: string
          phone: string
          postal_code: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          address: string
          area?: string | null
          created_at?: string
          district?: string | null
          division?: string | null
          full_name: string
          id?: string
          is_default?: boolean
          label?: string
          phone: string
          postal_code?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string
          area?: string | null
          created_at?: string
          district?: string | null
          division?: string | null
          full_name?: string
          id?: string
          is_default?: boolean
          label?: string
          phone?: string
          postal_code?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: string | null
        }
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: string | null
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wishlists: {
        Row: {
          created_at: string
          id: string
          product_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishlists_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      withdrawal_audit_logs: {
        Row: {
          action: string
          admin_id: string
          admin_name: string | null
          created_at: string
          id: string
          note: string | null
          reseller_id: string
          withdrawal_id: string
        }
        Insert: {
          action: string
          admin_id: string
          admin_name?: string | null
          created_at?: string
          id?: string
          note?: string | null
          reseller_id: string
          withdrawal_id: string
        }
        Update: {
          action?: string
          admin_id?: string
          admin_name?: string | null
          created_at?: string
          id?: string
          note?: string | null
          reseller_id?: string
          withdrawal_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      reseller_shops: {
        Row: {
          shop_name: string | null
          user_id: string | null
        }
        Insert: {
          shop_name?: string | null
          user_id?: string | null
        }
        Update: {
          shop_name?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      fluctuate_prices: { Args: never; Returns: undefined }
      has_admin_access: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      order_tracking_id: { Args: { _id: string }; Returns: string }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      track_order: { Args: { _tracking_id: string }; Returns: Json }
      validate_coupon: {
        Args: { _code: string; _subtotal: number }
        Returns: number
      }
    }
    Enums: {
      app_role: "admin" | "user" | "reseller" | "super_admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user", "reseller", "super_admin"],
    },
  },
} as const
