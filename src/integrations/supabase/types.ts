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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      admin_audit_log: {
        Row: {
          action: string
          admin_user_id: string
          created_at: string
          id: string
          metadata: Json | null
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_user_id: string
          created_at?: string
          id?: string
          metadata?: Json | null
          target_user_id?: string | null
        }
        Update: {
          action?: string
          admin_user_id?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          target_user_id?: string | null
        }
        Relationships: []
      }
      admin_pii_reveals: {
        Row: {
          admin_user_id: string
          created_at: string
          field: string
          id: string
          reason: string
          target_user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_user_id: string
          created_at?: string
          field: string
          id?: string
          reason: string
          target_user_id: string
        }
        Update: {
          admin_user_id?: string
          created_at?: string
          field?: string
          id?: string
          reason?: string
          target_user_id?: string
        }
        Relationships: []
      }
      admin_scopes: {
        Row: {
          created_at: string
          expires_at: string | null
          granted_by: string | null
          reason: string | null
          scope: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string | null
          granted_by?: string | null
          reason?: string | null
          scope: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          granted_by?: string | null
          reason?: string | null
          scope?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_users: {
        Row: {
          created_at: string
          email: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      agency_audit_log: {
        Row: {
          action: string
          actor_user_id: string | null
          agency_id: string
          created_at: string
          driver_user_id: string | null
          entity_id: string | null
          entity_type: string
          id: string
          metadata: NonNullable<Json>
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          agency_id: string
          created_at?: string
          driver_user_id?: string | null
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: NonNullable<Json>
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          agency_id?: string
          created_at?: string
          driver_user_id?: string | null
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: NonNullable<Json>
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agency_audit_log_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agency_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_client_requests: {
        Row: {
          agency_id: string
          assigned_member_user_id: string | null
          created_at: string
          decided_at: string | null
          decided_by_user_id: string | null
          driver_user_id: string
          id: string
          message: string | null
          phone: string | null
          preferred_contact_method: string | null
          requested_permissions: NonNullable<Json>
          selected_package_id: string | null
          status: Database["public"]["Enums"]["agency_client_request_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          assigned_member_user_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by_user_id?: string | null
          driver_user_id: string
          id?: string
          message?: string | null
          phone?: string | null
          preferred_contact_method?: string | null
          requested_permissions?: NonNullable<Json>
          selected_package_id?: string | null
          status?: Database["public"]["Enums"]["agency_client_request_status"]
          updated_at?: string
        }
        Update: {
          agency_id?: string
          assigned_member_user_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by_user_id?: string | null
          driver_user_id?: string
          id?: string
          message?: string | null
          phone?: string | null
          preferred_contact_method?: string | null
          requested_permissions?: NonNullable<Json>
          selected_package_id?: string | null
          status?: Database["public"]["Enums"]["agency_client_request_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_client_requests_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agency_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_client_requests_selected_package_id_fkey"
            columns: ["selected_package_id"]
            isOneToOne: false
            referencedRelation: "agency_service_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_delegation_requests: {
        Row: {
          agency_id: string
          client_request_id: string | null
          created_at: string
          created_by_user_id: string
          decided_at: string | null
          driver_user_id: string
          id: string
          member_invite_email: string
          member_user_id: string
          requested_permissions: NonNullable<Json>
          status: Database["public"]["Enums"]["agency_delegation_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          client_request_id?: string | null
          created_at?: string
          created_by_user_id: string
          decided_at?: string | null
          driver_user_id: string
          id?: string
          member_invite_email: string
          member_user_id: string
          requested_permissions?: NonNullable<Json>
          status?: Database["public"]["Enums"]["agency_delegation_status"]
          updated_at?: string
        }
        Update: {
          agency_id?: string
          client_request_id?: string | null
          created_at?: string
          created_by_user_id?: string
          decided_at?: string | null
          driver_user_id?: string
          id?: string
          member_invite_email?: string
          member_user_id?: string
          requested_permissions?: NonNullable<Json>
          status?: Database["public"]["Enums"]["agency_delegation_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_delegation_requests_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agency_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_delegation_requests_client_request_id_fkey"
            columns: ["client_request_id"]
            isOneToOne: false
            referencedRelation: "agency_client_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_entitlements: {
        Row: {
          active_client_limit: number | null
          agency_id: string
          created_at: string
          current_period_end: string | null
          id: string
          member_limit: number | null
          plan_key: string
          service_package_limit: number | null
          source: string
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_client_limit?: number | null
          agency_id: string
          created_at?: string
          current_period_end?: string | null
          id?: string
          member_limit?: number | null
          plan_key?: string
          service_package_limit?: number | null
          source?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Update: {
          active_client_limit?: number | null
          agency_id?: string
          created_at?: string
          current_period_end?: string | null
          id?: string
          member_limit?: number | null
          plan_key?: string
          service_package_limit?: number | null
          source?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_entitlements_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: true
            referencedRelation: "agency_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_members: {
        Row: {
          accepted_at: string | null
          agency_id: string
          created_at: string
          id: string
          invite_email: string
          invite_expires_at: string | null
          invite_token_hash: string | null
          invited_at: string
          member_user_id: string | null
          revoked_at: string | null
          role: Database["public"]["Enums"]["agency_member_role"]
          status: Database["public"]["Enums"]["agency_member_status"]
          updated_at: string
          workspace_permissions: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          agency_id: string
          created_at?: string
          id?: string
          invite_email: string
          invite_expires_at?: string | null
          invite_token_hash?: string | null
          invited_at?: string
          member_user_id?: string | null
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["agency_member_role"]
          status?: Database["public"]["Enums"]["agency_member_status"]
          updated_at?: string
          workspace_permissions?: NonNullable<Json>
        }
        Update: {
          accepted_at?: string | null
          agency_id?: string
          created_at?: string
          id?: string
          invite_email?: string
          invite_expires_at?: string | null
          invite_token_hash?: string | null
          invited_at?: string
          member_user_id?: string | null
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["agency_member_role"]
          status?: Database["public"]["Enums"]["agency_member_status"]
          updated_at?: string
          workspace_permissions?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "agency_members_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agency_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_profiles: {
        Row: {
          contact_email: string | null
          created_at: string
          description: string | null
          id: string
          lifecycle_changed_at: string | null
          lifecycle_status: string
          name: string
          owner_user_id: string
          slug: string | null
          status: Database["public"]["Enums"]["agency_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_email?: string | null
          created_at?: string
          description?: string | null
          id?: string
          lifecycle_changed_at?: string | null
          lifecycle_status?: string
          name: string
          owner_user_id: string
          slug?: string | null
          status?: Database["public"]["Enums"]["agency_status"]
          updated_at?: string
        }
        Update: {
          contact_email?: string | null
          created_at?: string
          description?: string | null
          id?: string
          lifecycle_changed_at?: string | null
          lifecycle_status?: string
          name?: string
          owner_user_id?: string
          slug?: string | null
          status?: Database["public"]["Enums"]["agency_status"]
          updated_at?: string
        }
        Relationships: []
      }
      agency_reviews: {
        Row: {
          agency_id: string
          body: string
          created_at: string
          driver_user_id: string
          id: string
          rating: number
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          body: string
          created_at?: string
          driver_user_id: string
          id?: string
          rating: number
        }
        Update: {
          agency_id?: string
          body?: string
          created_at?: string
          driver_user_id?: string
          id?: string
          rating?: number
        }
        Relationships: [
          {
            foreignKeyName: "agency_reviews_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agency_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_service_packages: {
        Row: {
          agency_id: string
          billing_frequency_display_text: string | null
          created_at: string
          description: string | null
          id: string
          included_services: NonNullable<Json>
          is_active: boolean
          name: string
          price_display_text: string | null
          recommended_permissions: NonNullable<Json>
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          billing_frequency_display_text?: string | null
          created_at?: string
          description?: string | null
          id?: string
          included_services?: NonNullable<Json>
          is_active?: boolean
          name: string
          price_display_text?: string | null
          recommended_permissions?: NonNullable<Json>
          sort_order?: number
          updated_at?: string
        }
        Update: {
          agency_id?: string
          billing_frequency_display_text?: string | null
          created_at?: string
          description?: string | null
          id?: string
          included_services?: NonNullable<Json>
          is_active?: boolean
          name?: string
          price_display_text?: string | null
          recommended_permissions?: NonNullable<Json>
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_service_packages_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agency_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      agency_work_items: {
        Row: {
          agency_id: string
          assigned_member_user_id: string | null
          client_request_id: string | null
          completed_at: string | null
          created_at: string
          created_by_user_id: string
          description: string | null
          driver_user_id: string
          due_date: string | null
          id: string
          last_driver_response: string | null
          last_driver_response_at: string | null
          priority: Database["public"]["Enums"]["agency_work_item_priority"]
          status: Database["public"]["Enums"]["agency_work_item_status"]
          title: string
          type: Database["public"]["Enums"]["agency_work_item_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agency_id: string
          assigned_member_user_id?: string | null
          client_request_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by_user_id: string
          description?: string | null
          driver_user_id: string
          due_date?: string | null
          id?: string
          last_driver_response?: string | null
          last_driver_response_at?: string | null
          priority?: Database["public"]["Enums"]["agency_work_item_priority"]
          status?: Database["public"]["Enums"]["agency_work_item_status"]
          title: string
          type?: Database["public"]["Enums"]["agency_work_item_type"]
          updated_at?: string
        }
        Update: {
          agency_id?: string
          assigned_member_user_id?: string | null
          client_request_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by_user_id?: string
          description?: string | null
          driver_user_id?: string
          due_date?: string | null
          id?: string
          last_driver_response?: string | null
          last_driver_response_at?: string | null
          priority?: Database["public"]["Enums"]["agency_work_item_priority"]
          status?: Database["public"]["Enums"]["agency_work_item_status"]
          title?: string
          type?: Database["public"]["Enums"]["agency_work_item_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agency_work_items_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "agency_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agency_work_items_client_request_id_fkey"
            columns: ["client_request_id"]
            isOneToOne: false
            referencedRelation: "agency_client_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_budget_config: {
        Row: {
          alert_threshold_pct: number
          id: number
          monthly_call_ceiling: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alert_threshold_pct?: number
          id: number
          monthly_call_ceiling?: number
          updated_at?: string
        }
        Update: {
          alert_threshold_pct?: number
          id?: number
          monthly_call_ceiling?: number
          updated_at?: string
        }
        Relationships: []
      }
      ai_insights: {
        Row: {
          content: string
          context_hash: string | null
          created_at: string
          generated_at: string
          id: string
          insight_type: string
          user_id: string
          week_start: string | null
        }
        ComputedFields: never
        Insert: {
          content: string
          context_hash?: string | null
          created_at?: string
          generated_at?: string
          id?: string
          insight_type: string
          user_id: string
          week_start?: string | null
        }
        Update: {
          content?: string
          context_hash?: string | null
          created_at?: string
          generated_at?: string
          id?: string
          insight_type?: string
          user_id?: string
          week_start?: string | null
        }
        Relationships: []
      }
      ai_usage: {
        Row: {
          created_at: string
          feature: string
          finalized_at: string | null
          id: string
          idempotency_key: string | null
          input_chars: number
          model: string | null
          status: string
          usage_day: string
          user_id: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          feature: string
          finalized_at?: string | null
          id?: string
          idempotency_key?: string | null
          input_chars?: number
          model?: string | null
          status?: string
          usage_day?: string
          user_id: string
          workspace_id?: string | null
        }
        Update: {
          created_at?: string
          feature?: string
          finalized_at?: string | null
          id?: string
          idempotency_key?: string | null
          input_chars?: number
          model?: string | null
          status?: string
          usage_day?: string
          user_id?: string
          workspace_id?: string | null
        }
        Relationships: []
      }
      application_events: {
        Row: {
          actor_type: string
          actor_user_id: string | null
          application_id: string
          created_at: string
          event_type: string
          id: string
          metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor_type: string
          actor_user_id?: string | null
          application_id: string
          created_at?: string
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Update: {
          actor_type?: string
          actor_user_id?: string | null
          application_id?: string
          created_at?: string
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "application_events_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "opportunity_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_audit_log: {
        Row: {
          action: string
          assistant_user_id: string
          created_at: string
          delegate_id: string
          driver_user_id: string
          entity_id: string | null
          entity_type: string | null
          id: string
          metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          assistant_user_id: string
          created_at?: string
          delegate_id: string
          driver_user_id: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          metadata?: NonNullable<Json>
        }
        Update: {
          action?: string
          assistant_user_id?: string
          created_at?: string
          delegate_id?: string
          driver_user_id?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          metadata?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "assistant_audit_log_delegate_id_fkey"
            columns: ["delegate_id"]
            isOneToOne: false
            referencedRelation: "driver_assistants"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          request_id: string
          role: string
          sources: string[]
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          request_id: string
          role: string
          sources?: string[]
          thread_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          request_id?: string
          role?: string
          sources?: string[]
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "assistant_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_pay_edit_requests: {
        Row: {
          assistant_user_id: string
          created_at: string
          decided_at: string | null
          delegate_id: string
          driver_user_id: string
          entity_id: string | null
          entity_type: string
          field: string
          id: string
          new_value: string
          old_value: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          assistant_user_id: string
          created_at?: string
          decided_at?: string | null
          delegate_id: string
          driver_user_id: string
          entity_id?: string | null
          entity_type: string
          field: string
          id?: string
          new_value: string
          old_value?: string | null
          status?: string
        }
        Update: {
          assistant_user_id?: string
          created_at?: string
          decided_at?: string | null
          delegate_id?: string
          driver_user_id?: string
          entity_id?: string | null
          entity_type?: string
          field?: string
          id?: string
          new_value?: string
          old_value?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_pay_edit_requests_delegate_id_fkey"
            columns: ["delegate_id"]
            isOneToOne: false
            referencedRelation: "driver_assistants"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_threads: {
        Row: {
          actor_user_id: string
          created_at: string
          expires_at: string
          id: string
          required_permissions: string[]
          scope_kind: string
          scope_target_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          created_at?: string
          expires_at?: string
          id?: string
          required_permissions: string[]
          scope_kind: string
          scope_target_id: string
        }
        Update: {
          actor_user_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          required_permissions?: string[]
          scope_kind?: string
          scope_target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_threads_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      assistant_usage: {
        Row: {
          actor_user_id: string
          created_at: string
          finished_at: string | null
          id: string
          lease_expires_at: string
          lease_id: string
          reply_message_id: string | null
          request_id: string
          session_id: string
          state: string
          thread_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          created_at?: string
          finished_at?: string | null
          id?: string
          lease_expires_at?: string
          lease_id?: string
          reply_message_id?: string | null
          request_id: string
          session_id: string
          state?: string
          thread_id?: string | null
        }
        Update: {
          actor_user_id?: string
          created_at?: string
          finished_at?: string | null
          id?: string
          lease_expires_at?: string
          lease_id?: string
          reply_message_id?: string | null
          request_id?: string
          session_id?: string
          state?: string
          thread_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assistant_usage_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "assistant_usage_reply_message_id_fkey"
            columns: ["reply_message_id"]
            isOneToOne: false
            referencedRelation: "assistant_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistant_usage_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "assistant_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      broker_stats: {
        Row: {
          avg_actual_pay: number
          avg_estimated_pay: number
          avg_variance_amount: number
          broker_id: string
          created_at: string
          days_to_invoice_avg: number | null
          days_to_pay_avg: number | null
          id: string
          last_load_date: string | null
          load_count: number
          reliability_score: number | null
          short_pay_count: number
          unpaid_count: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avg_actual_pay?: number
          avg_estimated_pay?: number
          avg_variance_amount?: number
          broker_id: string
          created_at?: string
          days_to_invoice_avg?: number | null
          days_to_pay_avg?: number | null
          id?: string
          last_load_date?: string | null
          load_count?: number
          reliability_score?: number | null
          short_pay_count?: number
          unpaid_count?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          avg_actual_pay?: number
          avg_estimated_pay?: number
          avg_variance_amount?: number
          broker_id?: string
          created_at?: string
          days_to_invoice_avg?: number | null
          days_to_pay_avg?: number | null
          id?: string
          last_load_date?: string | null
          load_count?: number
          reliability_score?: number | null
          short_pay_count?: number
          unpaid_count?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "broker_stats_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
        ]
      }
      brokers: {
        Row: {
          created_at: string
          email: string | null
          id: string
          mc_number: string | null
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          mc_number?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          mc_number?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      business_checkout_claims: {
        Row: {
          checkout_expires_at: string | null
          claim_token: string | null
          context: string
          created_at: string
          generation: number
          last_error_code: string | null
          lease_expires_at: string | null
          plan_key: string
          request_key: string
          state: string
          stripe_checkout_session_id: string | null
          subject_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          checkout_expires_at?: string | null
          claim_token?: string | null
          context: string
          created_at?: string
          generation?: number
          last_error_code?: string | null
          lease_expires_at?: string | null
          plan_key: string
          request_key: string
          state: string
          stripe_checkout_session_id?: string | null
          subject_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          checkout_expires_at?: string | null
          claim_token?: string | null
          context?: string
          created_at?: string
          generation?: number
          last_error_code?: string | null
          lease_expires_at?: string | null
          plan_key?: string
          request_key?: string
          state?: string
          stripe_checkout_session_id?: string | null
          subject_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      carrier_driver_relationships: {
        Row: {
          accepted_at: string | null
          created_at: string
          created_by_user_id: string
          driver_user_id: string
          employment_start_date: string | null
          ended_at: string | null
          id: string
          invited_at: string
          recruiter_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          created_by_user_id: string
          driver_user_id: string
          employment_start_date?: string | null
          ended_at?: string | null
          id?: string
          invited_at?: string
          recruiter_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          created_by_user_id?: string
          driver_user_id?: string
          employment_start_date?: string | null
          ended_at?: string | null
          id?: string
          invited_at?: string
          recruiter_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "carrier_driver_relationships_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      carrier_fleet_assets: {
        Row: {
          asset_type: string
          assigned_driver_name: string | null
          created_at: string
          created_by: string | null
          id: string
          inspection_expiry: string | null
          insurance_expiry: string | null
          notes: string | null
          recruiter_id: string
          registration_expiry: string | null
          status: string
          unit_number: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_type: string
          assigned_driver_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          inspection_expiry?: string | null
          insurance_expiry?: string | null
          notes?: string | null
          recruiter_id: string
          registration_expiry?: string | null
          status?: string
          unit_number: string
          updated_at?: string
        }
        Update: {
          asset_type?: string
          assigned_driver_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          inspection_expiry?: string | null
          insurance_expiry?: string | null
          notes?: string | null
          recruiter_id?: string
          registration_expiry?: string | null
          status?: string
          unit_number?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "carrier_fleet_assets_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      company_driver_invites: {
        Row: {
          created_at: string
          created_by_user_id: string
          email: string
          expires_at: string
          id: string
          recruiter_id: string
          relationship_id: string | null
          responded_by_user_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_user_id: string
          email: string
          expires_at?: string
          id?: string
          recruiter_id: string
          relationship_id?: string | null
          responded_by_user_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by_user_id?: string
          email?: string
          expires_at?: string
          id?: string
          recruiter_id?: string
          relationship_id?: string | null
          responded_by_user_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_driver_invites_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_driver_invites_relationship_id_fkey"
            columns: ["relationship_id"]
            isOneToOne: false
            referencedRelation: "carrier_driver_relationships"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_audit_log: {
        Row: {
          action: string
          actor_role: string | null
          actor_user_id: string | null
          contract_id: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          version_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_role?: string | null
          actor_user_id?: string | null
          contract_id: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          version_id?: string | null
        }
        Update: {
          action?: string
          actor_role?: string | null
          actor_user_id?: string | null
          contract_id?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          version_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contract_audit_log_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_audit_log_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "contract_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_clauses: {
        Row: {
          clause_type: string
          contract_id: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          page_ref: number | null
          raw_excerpt: string | null
          severity: string
          summary: string | null
          version_id: string
        }
        ComputedFields: never
        Insert: {
          clause_type: string
          contract_id: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          page_ref?: number | null
          raw_excerpt?: string | null
          severity?: string
          summary?: string | null
          version_id: string
        }
        Update: {
          clause_type?: string
          contract_id?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          page_ref?: number | null
          raw_excerpt?: string | null
          severity?: string
          summary?: string | null
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_clauses_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_clauses_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "contract_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_conversation_links: {
        Row: {
          application_id: string
          clause_id: string | null
          clause_type: string | null
          contract_id: string
          created_at: string
          created_by_user_id: string
          id: string
          kind: string
          message_id: string
          quick_action: string | null
          thread_id: string
          version_id: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          application_id: string
          clause_id?: string | null
          clause_type?: string | null
          contract_id: string
          created_at?: string
          created_by_user_id: string
          id?: string
          kind: string
          message_id: string
          quick_action?: string | null
          thread_id: string
          version_id: string
          version_number: number
        }
        Update: {
          application_id?: string
          clause_id?: string | null
          clause_type?: string | null
          contract_id?: string
          created_at?: string
          created_by_user_id?: string
          id?: string
          kind?: string
          message_id?: string
          quick_action?: string | null
          thread_id?: string
          version_id?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_conversation_links_clause_id_fkey"
            columns: ["clause_id"]
            isOneToOne: false
            referencedRelation: "contract_clauses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_conversation_links_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_conversation_links_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: true
            referencedRelation: "conversation_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_conversation_links_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "conversation_threads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_conversation_links_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "contract_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_reviews: {
        Row: {
          ai_findings: Json | null
          ai_summary: string | null
          contract_id: string
          created_at: string
          decision: string | null
          id: string
          notes: string | null
          reviewer_role: string
          reviewer_user_id: string | null
          updated_at: string
          version_id: string | null
        }
        ComputedFields: never
        Insert: {
          ai_findings?: Json | null
          ai_summary?: string | null
          contract_id: string
          created_at?: string
          decision?: string | null
          id?: string
          notes?: string | null
          reviewer_role: string
          reviewer_user_id?: string | null
          updated_at?: string
          version_id?: string | null
        }
        Update: {
          ai_findings?: Json | null
          ai_summary?: string | null
          contract_id?: string
          created_at?: string
          decision?: string | null
          id?: string
          notes?: string | null
          reviewer_role?: string
          reviewer_user_id?: string | null
          updated_at?: string
          version_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contract_reviews_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_reviews_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "contract_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_signatures: {
        Row: {
          contract_id: string
          created_at: string
          evidence: NonNullable<Json>
          id: string
          ip_address: string | null
          signature_method: string
          signed_at: string | null
          signer_role: string
          signer_user_id: string
          user_agent: string | null
          version_id: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          evidence?: NonNullable<Json>
          id?: string
          ip_address?: string | null
          signature_method?: string
          signed_at?: string | null
          signer_role: string
          signer_user_id: string
          user_agent?: string | null
          version_id: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          evidence?: NonNullable<Json>
          id?: string
          ip_address?: string | null
          signature_method?: string
          signed_at?: string | null
          signer_role?: string
          signer_user_id?: string
          user_agent?: string | null
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_signatures_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_signatures_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "contract_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_versions: {
        Row: {
          contract_id: string
          created_at: string
          extracted_text: string | null
          file_name: string
          file_size: number | null
          id: string
          mime_type: string | null
          page_count: number | null
          parse_error: string | null
          parse_status: string
          storage_bucket: string
          storage_path: string
          updated_at: string
          upload_status: string
          uploaded_at: string | null
          uploaded_by: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          extracted_text?: string | null
          file_name: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          page_count?: number | null
          parse_error?: string | null
          parse_status?: string
          storage_bucket?: string
          storage_path: string
          updated_at?: string
          upload_status?: string
          uploaded_at?: string | null
          uploaded_by: string
          version_number: number
        }
        Update: {
          contract_id?: string
          created_at?: string
          extracted_text?: string | null
          file_name?: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          page_count?: number | null
          parse_error?: string | null
          parse_status?: string
          storage_bucket?: string
          storage_path?: string
          updated_at?: string
          upload_status?: string
          uploaded_at?: string | null
          uploaded_by?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_versions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          application_id: string
          created_at: string
          current_version_id: string | null
          driver_user_id: string
          id: string
          metadata: NonNullable<Json>
          opportunity_id: string
          recruiter_id: string
          recruiter_user_id: string
          risk_score: number | null
          risk_tier: string | null
          status: Database["public"]["Enums"]["contract_status"]
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          created_at?: string
          current_version_id?: string | null
          driver_user_id: string
          id?: string
          metadata?: NonNullable<Json>
          opportunity_id: string
          recruiter_id: string
          recruiter_user_id: string
          risk_score?: number | null
          risk_tier?: string | null
          status?: Database["public"]["Enums"]["contract_status"]
          title?: string | null
          updated_at?: string
        }
        Update: {
          application_id?: string
          created_at?: string
          current_version_id?: string | null
          driver_user_id?: string
          id?: string
          metadata?: NonNullable<Json>
          opportunity_id?: string
          recruiter_id?: string
          recruiter_user_id?: string
          risk_score?: number | null
          risk_tier?: string | null
          status?: Database["public"]["Enums"]["contract_status"]
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contracts_application_fk"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "opportunity_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_current_version_fk"
            columns: ["current_version_id"]
            isOneToOne: false
            referencedRelation: "contract_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_opportunity_fk"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_recruiter_fk"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_blocks: {
        Row: {
          blocker_actor_type: string
          blocker_user_id: string
          created_at: string
          driver_user_id: string
          id: string
          recruiter_id: string
          source_thread_id: string | null
        }
        ComputedFields: never
        Insert: {
          blocker_actor_type: string
          blocker_user_id: string
          created_at?: string
          driver_user_id: string
          id?: string
          recruiter_id: string
          source_thread_id?: string | null
        }
        Update: {
          blocker_actor_type?: string
          blocker_user_id?: string
          created_at?: string
          driver_user_id?: string
          id?: string
          recruiter_id?: string
          source_thread_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversation_blocks_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_blocks_source_thread_id_fkey"
            columns: ["source_thread_id"]
            isOneToOne: false
            referencedRelation: "conversation_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_events: {
        Row: {
          actor_type: string
          actor_user_id: string | null
          created_at: string
          event_type: string
          id: string
          metadata: NonNullable<Json>
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          actor_type: string
          actor_user_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
          thread_id: string
        }
        Update: {
          actor_type?: string
          actor_user_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_events_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "conversation_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_messages: {
        Row: {
          body: string
          client_message_id: string
          created_at: string
          id: string
          message_type: string
          sender_actor_type: string
          sender_user_id: string
          source: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          client_message_id: string
          created_at?: string
          id?: string
          message_type?: string
          sender_actor_type: string
          sender_user_id: string
          source?: string
          thread_id: string
        }
        Update: {
          body?: string
          client_message_id?: string
          created_at?: string
          id?: string
          message_type?: string
          sender_actor_type?: string
          sender_user_id?: string
          source?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "conversation_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_participants: {
        Row: {
          id: string
          joined_at: string
          last_read_at: string | null
          left_at: string | null
          participant_role: string
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          joined_at?: string
          last_read_at?: string | null
          left_at?: string | null
          participant_role: string
          thread_id: string
          user_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          last_read_at?: string | null
          left_at?: string | null
          participant_role?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "conversation_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_reports: {
        Row: {
          created_at: string
          details: string | null
          driver_user_id: string
          id: string
          reason: string
          recruiter_id: string
          reported_actor_type: string
          reporter_actor_type: string
          reporter_user_id: string
          resolution: string | null
          reviewed_at: string | null
          reviewed_by_user_id: string | null
          status: string
          thread_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          driver_user_id: string
          id?: string
          reason: string
          recruiter_id: string
          reported_actor_type: string
          reporter_actor_type: string
          reporter_user_id: string
          resolution?: string | null
          reviewed_at?: string | null
          reviewed_by_user_id?: string | null
          status?: string
          thread_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          details?: string | null
          driver_user_id?: string
          id?: string
          reason?: string
          recruiter_id?: string
          reported_actor_type?: string
          reporter_actor_type?: string
          reporter_user_id?: string
          resolution?: string | null
          reviewed_at?: string | null
          reviewed_by_user_id?: string | null
          status?: string
          thread_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_reports_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_reports_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "conversation_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_threads: {
        Row: {
          accepted_at: string | null
          closed_at: string | null
          closed_by_user_id: string | null
          created_at: string
          declined_at: string | null
          driver_user_id: string
          id: string
          initiated_by_user_id: string
          opportunity_id: string | null
          recruiter_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          closed_at?: string | null
          closed_by_user_id?: string | null
          created_at?: string
          declined_at?: string | null
          driver_user_id: string
          id?: string
          initiated_by_user_id: string
          opportunity_id?: string | null
          recruiter_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          closed_at?: string | null
          closed_by_user_id?: string | null
          created_at?: string
          declined_at?: string | null
          driver_user_id?: string
          id?: string
          initiated_by_user_id?: string
          opportunity_id?: string | null
          recruiter_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_threads_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_threads_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_profile: {
        Row: {
          avg_mpg: number | null
          created_at: string
          days_per_1000_miles: number | null
          diesel_price_per_gallon: number | null
          eld_software_monthly: number | null
          estimated_monthly_miles: number | null
          id: string
          insurance_monthly: number | null
          lodging_per_day: number | null
          maintenance_per_mile: number | null
          meals_per_day: number | null
          min_margin_pct: number | null
          min_rpm: number | null
          other_fixed_monthly: number | null
          permits_licensing_monthly: number | null
          tires_per_mile: number | null
          tolls_per_mile: number | null
          trailer_payment: number | null
          truck_payment: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avg_mpg?: number | null
          created_at?: string
          days_per_1000_miles?: number | null
          diesel_price_per_gallon?: number | null
          eld_software_monthly?: number | null
          estimated_monthly_miles?: number | null
          id?: string
          insurance_monthly?: number | null
          lodging_per_day?: number | null
          maintenance_per_mile?: number | null
          meals_per_day?: number | null
          min_margin_pct?: number | null
          min_rpm?: number | null
          other_fixed_monthly?: number | null
          permits_licensing_monthly?: number | null
          tires_per_mile?: number | null
          tolls_per_mile?: number | null
          trailer_payment?: number | null
          truck_payment?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avg_mpg?: number | null
          created_at?: string
          days_per_1000_miles?: number | null
          diesel_price_per_gallon?: number | null
          eld_software_monthly?: number | null
          estimated_monthly_miles?: number | null
          id?: string
          insurance_monthly?: number | null
          lodging_per_day?: number | null
          maintenance_per_mile?: number | null
          meals_per_day?: number | null
          min_margin_pct?: number | null
          min_rpm?: number | null
          other_fixed_monthly?: number | null
          permits_licensing_monthly?: number | null
          tires_per_mile?: number | null
          tolls_per_mile?: number | null
          trailer_payment?: number | null
          truck_payment?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      creator_referral_profiles: {
        Row: {
          bio: string | null
          created_at: string
          disclosure_accepted_at: string | null
          display_name: string
          handle: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          created_at?: string
          disclosure_accepted_at?: string | null
          display_name: string
          handle: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          bio?: string | null
          created_at?: string
          disclosure_accepted_at?: string | null
          display_name?: string
          handle?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      dispatch_command_receipts: {
        Row: {
          action: string
          actor_user_id: string
          carrier_driver_relationship_id: string
          created_at: string
          driver_user_id: string
          id: string
          idempotency_key: string
          load_id: string | null
          recruiter_id: string
          requested_status: string | null
          source_channel: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id: string
          carrier_driver_relationship_id: string
          created_at?: string
          driver_user_id: string
          id?: string
          idempotency_key: string
          load_id?: string | null
          recruiter_id: string
          requested_status?: string | null
          source_channel: string
        }
        Update: {
          action?: string
          actor_user_id?: string
          carrier_driver_relationship_id?: string
          created_at?: string
          driver_user_id?: string
          id?: string
          idempotency_key?: string
          load_id?: string | null
          recruiter_id?: string
          requested_status?: string | null
          source_channel?: string
        }
        Relationships: [
          {
            foreignKeyName: "dispatch_command_receipts_carrier_driver_relationship_id_fkey"
            columns: ["carrier_driver_relationship_id"]
            isOneToOne: false
            referencedRelation: "carrier_driver_relationships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispatch_command_receipts_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispatch_command_receipts_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dispatch_exception_resolutions: {
        Row: {
          created_at: string
          id: string
          kind: string
          load_id: string
          note: string | null
          recruiter_id: string
          resolved_by_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          load_id: string
          note?: string | null
          recruiter_id: string
          resolved_by_user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          load_id?: string
          note?: string | null
          recruiter_id?: string
          resolved_by_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dispatch_exception_resolutions_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
        ]
      }
      dispatch_shift_handoffs: {
        Row: {
          author_user_id: string
          created_at: string
          id: string
          note: string
          open_items: string | null
          recruiter_id: string
        }
        ComputedFields: never
        Insert: {
          author_user_id: string
          created_at?: string
          id?: string
          note: string
          open_items?: string | null
          recruiter_id: string
        }
        Update: {
          author_user_id?: string
          created_at?: string
          id?: string
          note?: string
          open_items?: string | null
          recruiter_id?: string
        }
        Relationships: []
      }
      dispatcher_proof_profiles: {
        Row: {
          created_at: string
          headline: string | null
          is_public: boolean
          recruiter_id: string
          sections: NonNullable<Json>
          share_enabled: boolean
          share_slug: string | null
          share_token_hash: string | null
          show_dot_mc: boolean
          show_location: boolean
          updated_at: string
          updated_by_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          headline?: string | null
          is_public?: boolean
          recruiter_id: string
          sections?: NonNullable<Json>
          share_enabled?: boolean
          share_slug?: string | null
          share_token_hash?: string | null
          show_dot_mc?: boolean
          show_location?: boolean
          updated_at?: string
          updated_by_user_id?: string | null
        }
        Update: {
          created_at?: string
          headline?: string | null
          is_public?: boolean
          recruiter_id?: string
          sections?: NonNullable<Json>
          share_enabled?: boolean
          share_slug?: string | null
          share_token_hash?: string | null
          show_dot_mc?: boolean
          show_location?: boolean
          updated_at?: string
          updated_by_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dispatcher_proof_profiles_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: true
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dispatcher_reviews: {
        Row: {
          body: string
          created_at: string
          dispatcher_response: string | null
          display_name_snapshot: string | null
          driver_updated_at: string | null
          driver_user_id: string
          id: string
          is_anonymous: boolean
          moderation_status: string
          original_body: string | null
          original_rating: number | null
          rating: number
          recruiter_id: string
          relationship_id: string
          report_count: number
          resolved_at: string | null
          responded_at: string | null
          responded_by_user_id: string | null
          updated_at: string
          withdrawn_at: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          dispatcher_response?: string | null
          display_name_snapshot?: string | null
          driver_updated_at?: string | null
          driver_user_id: string
          id?: string
          is_anonymous?: boolean
          moderation_status?: string
          original_body?: string | null
          original_rating?: number | null
          rating: number
          recruiter_id: string
          relationship_id: string
          report_count?: number
          resolved_at?: string | null
          responded_at?: string | null
          responded_by_user_id?: string | null
          updated_at?: string
          withdrawn_at?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          dispatcher_response?: string | null
          display_name_snapshot?: string | null
          driver_updated_at?: string | null
          driver_user_id?: string
          id?: string
          is_anonymous?: boolean
          moderation_status?: string
          original_body?: string | null
          original_rating?: number | null
          rating?: number
          recruiter_id?: string
          relationship_id?: string
          report_count?: number
          resolved_at?: string | null
          responded_at?: string | null
          responded_by_user_id?: string | null
          updated_at?: string
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dispatcher_reviews_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispatcher_reviews_relationship_id_fkey"
            columns: ["relationship_id"]
            isOneToOne: true
            referencedRelation: "carrier_driver_relationships"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_assistants: {
        Row: {
          accepted_at: string | null
          agency_delegation_id: string | null
          assistant_user_id: string | null
          bot_access: boolean
          created_at: string
          driver_user_id: string
          expires_at: string | null
          id: string
          invite_email: string
          invite_token_hash: string | null
          invited_at: string
          last_active_at: string | null
          permissions: NonNullable<Json>
          preset: string | null
          revoked_at: string | null
          status: Database["public"]["Enums"]["assistant_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          agency_delegation_id?: string | null
          assistant_user_id?: string | null
          bot_access?: boolean
          created_at?: string
          driver_user_id: string
          expires_at?: string | null
          id?: string
          invite_email: string
          invite_token_hash?: string | null
          invited_at?: string
          last_active_at?: string | null
          permissions?: NonNullable<Json>
          preset?: string | null
          revoked_at?: string | null
          status?: Database["public"]["Enums"]["assistant_status"]
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          agency_delegation_id?: string | null
          assistant_user_id?: string | null
          bot_access?: boolean
          created_at?: string
          driver_user_id?: string
          expires_at?: string | null
          id?: string
          invite_email?: string
          invite_token_hash?: string | null
          invited_at?: string
          last_active_at?: string | null
          permissions?: NonNullable<Json>
          preset?: string | null
          revoked_at?: string | null
          status?: Database["public"]["Enums"]["assistant_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_assistants_agency_delegation_id_fkey"
            columns: ["agency_delegation_id"]
            isOneToOne: false
            referencedRelation: "agency_delegation_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_bonus_criteria: {
        Row: {
          amount: number
          category: string
          company_name_snapshot: string
          created_at: string
          created_by_user_id: string
          currency: string
          driver_user_id: string
          id: string
          period_end: string
          period_start: string
          plain_terms: string
          recruiter_id: string
          snapshot: NonNullable<Json>
          status: string
          threshold_score: number
          driver_bonus_criteria_json: Json | null
        }
        ComputedFields: "driver_bonus_criteria_json"
        Insert: {
          amount: number
          category: string
          company_name_snapshot: string
          created_at?: string
          created_by_user_id: string
          currency?: string
          driver_user_id: string
          id?: string
          period_end: string
          period_start: string
          plain_terms: string
          recruiter_id: string
          snapshot: NonNullable<Json>
          status?: string
          threshold_score: number
        }
        Update: {
          amount?: number
          category?: string
          company_name_snapshot?: string
          created_at?: string
          created_by_user_id?: string
          currency?: string
          driver_user_id?: string
          id?: string
          period_end?: string
          period_start?: string
          plain_terms?: string
          recruiter_id?: string
          snapshot?: NonNullable<Json>
          status?: string
          threshold_score?: number
        }
        Relationships: [
          {
            foreignKeyName: "driver_bonus_criteria_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_contact_preferences: {
        Row: {
          allow_calls: boolean
          preferred_call_times: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allow_calls?: boolean
          preferred_call_times?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          allow_calls?: boolean
          preferred_call_times?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      driver_opportunity_profiles: {
        Row: {
          allow_verified_recruiter_contact: boolean
          available_start_date: string | null
          cdl_class: string | null
          city: string | null
          contact_preference: string
          created_at: string
          email: string | null
          endorsements: string[]
          full_name: string | null
          id: string
          min_effective_rpm: number | null
          min_weekly_gross: number | null
          min_weekly_net: number | null
          phone: string | null
          preferred_driver_type: string | null
          preferred_home_time: string | null
          preferred_route_type: string | null
          preferred_states: string[]
          profile_completed: boolean
          state: string | null
          trailer_experience: string[]
          updated_at: string
          user_id: string
          visibility: string
          willing_to_relocate: boolean
          years_experience: number | null
        }
        ComputedFields: never
        Insert: {
          allow_verified_recruiter_contact?: boolean
          available_start_date?: string | null
          cdl_class?: string | null
          city?: string | null
          contact_preference?: string
          created_at?: string
          email?: string | null
          endorsements?: string[]
          full_name?: string | null
          id?: string
          min_effective_rpm?: number | null
          min_weekly_gross?: number | null
          min_weekly_net?: number | null
          phone?: string | null
          preferred_driver_type?: string | null
          preferred_home_time?: string | null
          preferred_route_type?: string | null
          preferred_states?: string[]
          profile_completed?: boolean
          state?: string | null
          trailer_experience?: string[]
          updated_at?: string
          user_id: string
          visibility?: string
          willing_to_relocate?: boolean
          years_experience?: number | null
        }
        Update: {
          allow_verified_recruiter_contact?: boolean
          available_start_date?: string | null
          cdl_class?: string | null
          city?: string | null
          contact_preference?: string
          created_at?: string
          email?: string | null
          endorsements?: string[]
          full_name?: string | null
          id?: string
          min_effective_rpm?: number | null
          min_weekly_gross?: number | null
          min_weekly_net?: number | null
          phone?: string | null
          preferred_driver_type?: string | null
          preferred_home_time?: string | null
          preferred_route_type?: string | null
          preferred_states?: string[]
          profile_completed?: boolean
          state?: string | null
          trailer_experience?: string[]
          updated_at?: string
          user_id?: string
          visibility?: string
          willing_to_relocate?: boolean
          years_experience?: number | null
        }
        Relationships: []
      }
      driver_point_events: {
        Row: {
          amount: number
          category: string
          created_at: string
          id: string
          source_id: string
          source_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: string
          created_at?: string
          id?: string
          source_id: string
          source_type: string
          user_id: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          id?: string
          source_id?: string
          source_type?: string
          user_id?: string
        }
        Relationships: []
      }
      driver_points: {
        Row: {
          best_weekly_period_start: string | null
          best_weekly_points: number
          last_activity_date: string | null
          load_points: number
          parking_points: number
          streak_days: number
          total_points: number
          updated_at: string
          user_id: string
          weekly_period_start: string | null
          weekly_points: number
        }
        ComputedFields: never
        Insert: {
          best_weekly_period_start?: string | null
          best_weekly_points?: number
          last_activity_date?: string | null
          load_points?: number
          parking_points?: number
          streak_days?: number
          total_points?: number
          updated_at?: string
          user_id: string
          weekly_period_start?: string | null
          weekly_points?: number
        }
        Update: {
          best_weekly_period_start?: string | null
          best_weekly_points?: number
          last_activity_date?: string | null
          load_points?: number
          parking_points?: number
          streak_days?: number
          total_points?: number
          updated_at?: string
          user_id?: string
          weekly_period_start?: string | null
          weekly_points?: number
        }
        Relationships: []
      }
      driver_pro_grants: {
        Row: {
          campaign: string
          claim_deadline: string
          claimed_at: string | null
          created_at: string
          ends_at: string | null
          starts_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign?: string
          claim_deadline: string
          claimed_at?: string | null
          created_at?: string
          ends_at?: string | null
          starts_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          campaign?: string
          claim_deadline?: string
          claimed_at?: string | null
          created_at?: string
          ends_at?: string | null
          starts_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      driver_referrals: {
        Row: {
          bonus_amount_snapshot: number | null
          bonus_due_at: string | null
          bonus_terms_snapshot: string | null
          consent_confirmed: boolean
          created_at: string
          creator_handle_snapshot: string | null
          hired_at: string | null
          id: string
          last_status_at: string
          opportunity_id: string
          paid_marked_at: string | null
          payment_trigger_snapshot: string | null
          recruiter_id: string
          referred_driver_email: string | null
          referred_driver_name: string | null
          referred_driver_note: string | null
          referred_driver_phone: string | null
          referred_driver_user_id: string | null
          referrer_receipt_at: string | null
          referrer_receipt_status: string
          referring_driver_id: string
          source_kind: string
          status: string
          updated_at: string
          waiting_period_days_snapshot: number | null
        }
        ComputedFields: never
        Insert: {
          bonus_amount_snapshot?: number | null
          bonus_due_at?: string | null
          bonus_terms_snapshot?: string | null
          consent_confirmed?: boolean
          created_at?: string
          creator_handle_snapshot?: string | null
          hired_at?: string | null
          id?: string
          last_status_at?: string
          opportunity_id: string
          paid_marked_at?: string | null
          payment_trigger_snapshot?: string | null
          recruiter_id: string
          referred_driver_email?: string | null
          referred_driver_name?: string | null
          referred_driver_note?: string | null
          referred_driver_phone?: string | null
          referred_driver_user_id?: string | null
          referrer_receipt_at?: string | null
          referrer_receipt_status?: string
          referring_driver_id: string
          source_kind?: string
          status?: string
          updated_at?: string
          waiting_period_days_snapshot?: number | null
        }
        Update: {
          bonus_amount_snapshot?: number | null
          bonus_due_at?: string | null
          bonus_terms_snapshot?: string | null
          consent_confirmed?: boolean
          created_at?: string
          creator_handle_snapshot?: string | null
          hired_at?: string | null
          id?: string
          last_status_at?: string
          opportunity_id?: string
          paid_marked_at?: string | null
          payment_trigger_snapshot?: string | null
          recruiter_id?: string
          referred_driver_email?: string | null
          referred_driver_name?: string | null
          referred_driver_note?: string | null
          referred_driver_phone?: string | null
          referred_driver_user_id?: string | null
          referrer_receipt_at?: string | null
          referrer_receipt_status?: string
          referring_driver_id?: string
          source_kind?: string
          status?: string
          updated_at?: string
          waiting_period_days_snapshot?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "driver_referrals_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_referrals_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_report_card_profiles: {
        Row: {
          created_at: string
          driver_user_id: string
          headline: string | null
          is_public: boolean
          sections: NonNullable<Json>
          share_enabled: boolean
          share_slug: string | null
          share_token_hash: string | null
          show_name: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          driver_user_id: string
          headline?: string | null
          is_public?: boolean
          sections?: NonNullable<Json>
          share_enabled?: boolean
          share_slug?: string | null
          share_token_hash?: string | null
          show_name?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          driver_user_id?: string
          headline?: string | null
          is_public?: boolean
          sections?: NonNullable<Json>
          share_enabled?: boolean
          share_slug?: string | null
          share_token_hash?: string | null
          show_name?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      driver_report_ratings: {
        Row: {
          application_id: string | null
          basis_type: string
          category: string
          company_name_snapshot: string
          company_responded_at: string | null
          company_responded_by_user_id: string | null
          company_response: string | null
          created_at: string
          dispute_note: string | null
          dispute_status: string
          disputed_at: string | null
          driver_user_id: string
          expires_at: string
          factual_basis: string
          id: string
          load_id: string | null
          moderated_at: string | null
          moderation_note: string | null
          moderation_outcome: string | null
          moderation_status: string
          rated_by_user_id: string
          recruiter_id: string
          relationship_id: string | null
          score: number
          updated_at: string
          driver_report_rating_json: Json | null
        }
        ComputedFields: "driver_report_rating_json"
        Insert: {
          application_id?: string | null
          basis_type: string
          category: string
          company_name_snapshot: string
          company_responded_at?: string | null
          company_responded_by_user_id?: string | null
          company_response?: string | null
          created_at?: string
          dispute_note?: string | null
          dispute_status?: string
          disputed_at?: string | null
          driver_user_id: string
          expires_at?: string
          factual_basis: string
          id?: string
          load_id?: string | null
          moderated_at?: string | null
          moderation_note?: string | null
          moderation_outcome?: string | null
          moderation_status?: string
          rated_by_user_id: string
          recruiter_id: string
          relationship_id?: string | null
          score: number
          updated_at?: string
        }
        Update: {
          application_id?: string | null
          basis_type?: string
          category?: string
          company_name_snapshot?: string
          company_responded_at?: string | null
          company_responded_by_user_id?: string | null
          company_response?: string | null
          created_at?: string
          dispute_note?: string | null
          dispute_status?: string
          disputed_at?: string | null
          driver_user_id?: string
          expires_at?: string
          factual_basis?: string
          id?: string
          load_id?: string | null
          moderated_at?: string | null
          moderation_note?: string | null
          moderation_outcome?: string | null
          moderation_status?: string
          rated_by_user_id?: string
          recruiter_id?: string
          relationship_id?: string | null
          score?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_report_ratings_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "opportunity_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_report_ratings_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_report_ratings_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_report_ratings_relationship_id_fkey"
            columns: ["relationship_id"]
            isOneToOne: false
            referencedRelation: "carrier_driver_relationships"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_settlement_events: {
        Row: {
          actor_user_id: string | null
          created_at: string
          event_type: string
          id: string
          metadata: NonNullable<Json>
          settlement_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
          settlement_id: string
        }
        Update: {
          actor_user_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          settlement_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_settlement_events_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "driver_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_settlement_items: {
        Row: {
          amount: number
          category: string | null
          created_at: string
          created_by_user_id: string
          deadhead_miles_snapshot: number | null
          delivery_date_snapshot: string | null
          description: string | null
          destination_snapshot: string | null
          eligible_revenue_snapshot: number | null
          expected_amount_snapshot: number | null
          id: string
          item_type: string
          load_reference_snapshot: string | null
          loaded_miles_snapshot: number | null
          origin_snapshot: string | null
          pay_method: string | null
          payable_miles_snapshot: number | null
          pickup_date_snapshot: string | null
          quantity: number | null
          rate: number | null
          settlement_id: string
          sort_order: number
          unit_label: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category?: string | null
          created_at?: string
          created_by_user_id: string
          deadhead_miles_snapshot?: number | null
          delivery_date_snapshot?: string | null
          description?: string | null
          destination_snapshot?: string | null
          eligible_revenue_snapshot?: number | null
          expected_amount_snapshot?: number | null
          id?: string
          item_type: string
          load_reference_snapshot?: string | null
          loaded_miles_snapshot?: number | null
          origin_snapshot?: string | null
          pay_method?: string | null
          payable_miles_snapshot?: number | null
          pickup_date_snapshot?: string | null
          quantity?: number | null
          rate?: number | null
          settlement_id: string
          sort_order?: number
          unit_label?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: string | null
          created_at?: string
          created_by_user_id?: string
          deadhead_miles_snapshot?: number | null
          delivery_date_snapshot?: string | null
          description?: string | null
          destination_snapshot?: string | null
          eligible_revenue_snapshot?: number | null
          expected_amount_snapshot?: number | null
          id?: string
          item_type?: string
          load_reference_snapshot?: string | null
          loaded_miles_snapshot?: number | null
          origin_snapshot?: string | null
          pay_method?: string | null
          payable_miles_snapshot?: number | null
          pickup_date_snapshot?: string | null
          quantity?: number | null
          rate?: number | null
          settlement_id?: string
          sort_order?: number
          unit_label?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_settlement_items_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "driver_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_settlement_matches: {
        Row: {
          confidence: number | null
          created_at: string
          driver_load_id: string
          id: string
          match_state: string
          matched_at: string | null
          matched_by_user_id: string | null
          settlement_item_id: string
        }
        ComputedFields: never
        Insert: {
          confidence?: number | null
          created_at?: string
          driver_load_id: string
          id?: string
          match_state: string
          matched_at?: string | null
          matched_by_user_id?: string | null
          settlement_item_id: string
        }
        Update: {
          confidence?: number | null
          created_at?: string
          driver_load_id?: string
          id?: string
          match_state?: string
          matched_at?: string | null
          matched_by_user_id?: string | null
          settlement_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_settlement_matches_driver_load_id_fkey"
            columns: ["driver_load_id"]
            isOneToOne: false
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_settlement_matches_settlement_item_id_fkey"
            columns: ["settlement_item_id"]
            isOneToOne: false
            referencedRelation: "driver_settlement_items"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_settlements: {
        Row: {
          agency_id: string | null
          calculation_version: string
          carrier_driver_relationship_id: string | null
          carrier_recruiter_profile_id: string | null
          created_at: string
          created_by_user_id: string
          driver_user_id: string
          finalized_at: string | null
          finalized_by_user_id: string | null
          id: string
          notes: string | null
          pay_date: string | null
          payer_name_snapshot: string | null
          period_end: string
          period_start: string
          reported_gross_amount: number | null
          reported_net_amount: number | null
          source: string
          source_display_name_snapshot: string | null
          statement_reference: string | null
          status: string
          supersedes_settlement_id: string | null
          updated_at: string
          version_number: number
          voided_at: string | null
          voided_by_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          agency_id?: string | null
          calculation_version?: string
          carrier_driver_relationship_id?: string | null
          carrier_recruiter_profile_id?: string | null
          created_at?: string
          created_by_user_id: string
          driver_user_id: string
          finalized_at?: string | null
          finalized_by_user_id?: string | null
          id?: string
          notes?: string | null
          pay_date?: string | null
          payer_name_snapshot?: string | null
          period_end: string
          period_start: string
          reported_gross_amount?: number | null
          reported_net_amount?: number | null
          source: string
          source_display_name_snapshot?: string | null
          statement_reference?: string | null
          status?: string
          supersedes_settlement_id?: string | null
          updated_at?: string
          version_number?: number
          voided_at?: string | null
          voided_by_user_id?: string | null
        }
        Update: {
          agency_id?: string | null
          calculation_version?: string
          carrier_driver_relationship_id?: string | null
          carrier_recruiter_profile_id?: string | null
          created_at?: string
          created_by_user_id?: string
          driver_user_id?: string
          finalized_at?: string | null
          finalized_by_user_id?: string | null
          id?: string
          notes?: string | null
          pay_date?: string | null
          payer_name_snapshot?: string | null
          period_end?: string
          period_start?: string
          reported_gross_amount?: number | null
          reported_net_amount?: number | null
          source?: string
          source_display_name_snapshot?: string | null
          statement_reference?: string | null
          status?: string
          supersedes_settlement_id?: string | null
          updated_at?: string
          version_number?: number
          voided_at?: string | null
          voided_by_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "driver_settlements_supersedes_settlement_id_fkey"
            columns: ["supersedes_settlement_id"]
            isOneToOne: false
            referencedRelation: "driver_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      expense_automation_logs: {
        Row: {
          created_at: string
          id: string
          parse_confidence: number | null
          parsed_json: Json | null
          raw_text: string | null
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          parse_confidence?: number | null
          parsed_json?: Json | null
          raw_text?: string | null
          source: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          parse_confidence?: number | null
          parsed_json?: Json | null
          raw_text?: string | null
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      expenses: {
        Row: {
          amount: number
          assistant_delegate_id: string | null
          category: string
          created_at: string
          created_by_user_id: string | null
          expense_date: string
          expense_type: string
          gallons: number | null
          id: string
          linked_load_id: string | null
          notes: string | null
          updated_at: string
          updated_by_user_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          assistant_delegate_id?: string | null
          category: string
          created_at?: string
          created_by_user_id?: string | null
          expense_date: string
          expense_type?: string
          gallons?: number | null
          id?: string
          linked_load_id?: string | null
          notes?: string | null
          updated_at?: string
          updated_by_user_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          assistant_delegate_id?: string | null
          category?: string
          created_at?: string
          created_by_user_id?: string | null
          expense_date?: string
          expense_type?: string
          gallons?: number | null
          id?: string
          linked_load_id?: string | null
          notes?: string | null
          updated_at?: string
          updated_by_user_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_assistant_delegate_id_fkey"
            columns: ["assistant_delegate_id"]
            isOneToOne: false
            referencedRelation: "driver_assistants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_linked_load_id_fkey"
            columns: ["linked_load_id"]
            isOneToOne: false
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
        ]
      }
      facility_memory: {
        Row: {
          created_at: string
          dont_send_again: boolean
          driver_user_id: string
          facility_key: string
          facility_label: string
          id: string
          load_id: string
          moderation_status: string
          note: string | null
          rating: number | null
          recruiter_id: string | null
          tags: string[]
          updated_at: string
          verified_visit: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dont_send_again?: boolean
          driver_user_id: string
          facility_key: string
          facility_label: string
          id?: string
          load_id: string
          moderation_status?: string
          note?: string | null
          rating?: number | null
          recruiter_id?: string | null
          tags?: string[]
          updated_at?: string
          verified_visit?: boolean
        }
        Update: {
          created_at?: string
          dont_send_again?: boolean
          driver_user_id?: string
          facility_key?: string
          facility_label?: string
          id?: string
          load_id?: string
          moderation_status?: string
          note?: string | null
          rating?: number | null
          recruiter_id?: string | null
          tags?: string[]
          updated_at?: string
          verified_visit?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "facility_memory_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: true
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_admin_state: {
        Row: {
          admin_notes: string | null
          admin_reply: string | null
          alert_sent_at: string | null
          digest_sent_at: string | null
          feedback_id: string
          read_at: string | null
          replied_at: string | null
          replied_by: string | null
          resolved_at: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          admin_reply?: string | null
          alert_sent_at?: string | null
          digest_sent_at?: string | null
          feedback_id: string
          read_at?: string | null
          replied_at?: string | null
          replied_by?: string | null
          resolved_at?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          admin_notes?: string | null
          admin_reply?: string | null
          alert_sent_at?: string | null
          digest_sent_at?: string | null
          feedback_id?: string
          read_at?: string | null
          replied_at?: string | null
          replied_by?: string | null
          resolved_at?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feedback_admin_state_feedback_id_fkey"
            columns: ["feedback_id"]
            isOneToOne: true
            referencedRelation: "feedback_responses"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_responses: {
        Row: {
          app_version: string | null
          category: string | null
          created_at: string
          device_class: string | null
          id: string
          idempotency_key: string | null
          loads_count: number
          reply_email: string | null
          response: string
          source_channel: string | null
          source_company_name: string | null
          source_page: string | null
          source_role: string | null
          source_verified: boolean
          source_workspace_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          category?: string | null
          created_at?: string
          device_class?: string | null
          id?: string
          idempotency_key?: string | null
          loads_count?: number
          reply_email?: string | null
          response: string
          source_channel?: string | null
          source_company_name?: string | null
          source_page?: string | null
          source_role?: string | null
          source_verified?: boolean
          source_workspace_id?: string | null
          user_id: string
        }
        Update: {
          app_version?: string | null
          category?: string | null
          created_at?: string
          device_class?: string | null
          id?: string
          idempotency_key?: string | null
          loads_count?: number
          reply_email?: string | null
          response?: string
          source_channel?: string | null
          source_company_name?: string | null
          source_page?: string | null
          source_role?: string | null
          source_verified?: boolean
          source_workspace_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      fuel_logs: {
        Row: {
          assistant_delegate_id: string | null
          created_at: string
          created_by_user_id: string | null
          date: string
          gallons: number
          id: string
          jurisdiction_country: string | null
          jurisdiction_state: string | null
          linked_load_id: string | null
          notes: string | null
          odometer: number | null
          price_per_gallon: number
          station: string | null
          total_cost: number
          updated_at: string
          updated_by_user_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assistant_delegate_id?: string | null
          created_at?: string
          created_by_user_id?: string | null
          date: string
          gallons: number
          id?: string
          jurisdiction_country?: string | null
          jurisdiction_state?: string | null
          linked_load_id?: string | null
          notes?: string | null
          odometer?: number | null
          price_per_gallon: number
          station?: string | null
          total_cost: number
          updated_at?: string
          updated_by_user_id?: string | null
          user_id: string
        }
        Update: {
          assistant_delegate_id?: string | null
          created_at?: string
          created_by_user_id?: string | null
          date?: string
          gallons?: number
          id?: string
          jurisdiction_country?: string | null
          jurisdiction_state?: string | null
          linked_load_id?: string | null
          notes?: string | null
          odometer?: number | null
          price_per_gallon?: number
          station?: string | null
          total_cost?: number
          updated_at?: string
          updated_by_user_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fuel_logs_assistant_delegate_id_fkey"
            columns: ["assistant_delegate_id"]
            isOneToOne: false
            referencedRelation: "driver_assistants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fuel_logs_linked_load_id_fkey"
            columns: ["linked_load_id"]
            isOneToOne: false
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
        ]
      }
      hire_onboarding_checklists: {
        Row: {
          application_id: string
          created_at: string
          driver_user_id: string
          id: string
          invite_error: string | null
          invite_status: string | null
          recruiter_id: string
          relationship_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          created_at?: string
          driver_user_id: string
          id?: string
          invite_error?: string | null
          invite_status?: string | null
          recruiter_id: string
          relationship_id?: string | null
          updated_at?: string
        }
        Update: {
          application_id?: string
          created_at?: string
          driver_user_id?: string
          id?: string
          invite_error?: string | null
          invite_status?: string | null
          recruiter_id?: string
          relationship_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hire_onboarding_checklists_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "opportunity_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      lane_stats: {
        Row: {
          avg_days_to_pay: number | null
          avg_deadhead_miles: number
          avg_loaded_miles: number
          avg_margin_pct: number
          avg_net_profit: number
          avg_rpm: number
          created_at: string
          destination_market: string | null
          id: string
          lane_key: string
          last_load_date: string | null
          load_count: number
          origin_market: string | null
          trend_direction: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avg_days_to_pay?: number | null
          avg_deadhead_miles?: number
          avg_loaded_miles?: number
          avg_margin_pct?: number
          avg_net_profit?: number
          avg_rpm?: number
          created_at?: string
          destination_market?: string | null
          id?: string
          lane_key: string
          last_load_date?: string | null
          load_count?: number
          origin_market?: string | null
          trend_direction?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avg_days_to_pay?: number | null
          avg_deadhead_miles?: number
          avg_loaded_miles?: number
          avg_margin_pct?: number
          avg_net_profit?: number
          avg_rpm?: number
          created_at?: string
          destination_market?: string | null
          id?: string
          lane_key?: string
          last_load_date?: string | null
          load_count?: number
          origin_market?: string | null
          trend_direction?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      lead_magnet_signups: {
        Row: {
          bundle_name: string
          bundle_version: string
          converted_user_id: string | null
          created_at: string
          download_sent_at: string | null
          downloaded_at: string | null
          email: string
          email_lower: string | null
          first_name: string | null
          id: string
          source_page: string | null
          updated_at: string
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
        }
        ComputedFields: never
        Insert: {
          bundle_name?: string
          bundle_version?: string
          converted_user_id?: string | null
          created_at?: string
          download_sent_at?: string | null
          downloaded_at?: string | null
          email: string
          email_lower?: never
          first_name?: string | null
          id?: string
          source_page?: string | null
          updated_at?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Update: {
          bundle_name?: string
          bundle_version?: string
          converted_user_id?: string | null
          created_at?: string
          download_sent_at?: string | null
          downloaded_at?: string | null
          email?: string
          email_lower?: never
          first_name?: string | null
          id?: string
          source_page?: string | null
          updated_at?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Relationships: []
      }
      load_accessorials: {
        Row: {
          amount: number
          captured_by_user_id: string
          carrier_driver_relationship_id: string | null
          created_at: string
          decided_at: string | null
          decided_by_user_id: string | null
          driver_user_id: string
          id: string
          kind: string
          load_id: string
          minutes: number | null
          note: string | null
          recruiter_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          captured_by_user_id: string
          carrier_driver_relationship_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by_user_id?: string | null
          driver_user_id: string
          id?: string
          kind: string
          load_id: string
          minutes?: number | null
          note?: string | null
          recruiter_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          captured_by_user_id?: string
          carrier_driver_relationship_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by_user_id?: string | null
          driver_user_id?: string
          id?: string
          kind?: string
          load_id?: string
          minutes?: number | null
          note?: string | null
          recruiter_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "load_accessorials_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
        ]
      }
      load_events: {
        Row: {
          actor_user_id: string | null
          carrier_driver_relationship_id: string | null
          created_at: string
          driver_user_id: string
          event_type: string
          from_status: string | null
          id: string
          load_id: string
          metadata: NonNullable<Json>
          recruiter_id: string | null
          source_channel: string
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          carrier_driver_relationship_id?: string | null
          created_at?: string
          driver_user_id: string
          event_type: string
          from_status?: string | null
          id?: string
          load_id: string
          metadata?: NonNullable<Json>
          recruiter_id?: string | null
          source_channel: string
          to_status?: string | null
        }
        Update: {
          actor_user_id?: string | null
          carrier_driver_relationship_id?: string | null
          created_at?: string
          driver_user_id?: string
          event_type?: string
          from_status?: string | null
          id?: string
          load_id?: string
          metadata?: NonNullable<Json>
          recruiter_id?: string | null
          source_channel?: string
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "load_events_carrier_driver_relationship_id_fkey"
            columns: ["carrier_driver_relationship_id"]
            isOneToOne: false
            referencedRelation: "carrier_driver_relationships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_events_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_events_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      load_ratecons: {
        Row: {
          carrier_driver_relationship_id: string | null
          created_at: string
          driver_user_id: string
          extracted: NonNullable<Json>
          file_name: string
          id: string
          load_id: string
          mime_type: string | null
          recruiter_id: string | null
          review_status: string
          reviewed_at: string | null
          reviewed_by_user_id: string | null
          size_bytes: number | null
          storage_path: string
          uploaded_by_user_id: string
        }
        ComputedFields: never
        Insert: {
          carrier_driver_relationship_id?: string | null
          created_at?: string
          driver_user_id: string
          extracted?: NonNullable<Json>
          file_name: string
          id?: string
          load_id: string
          mime_type?: string | null
          recruiter_id?: string | null
          review_status?: string
          reviewed_at?: string | null
          reviewed_by_user_id?: string | null
          size_bytes?: number | null
          storage_path: string
          uploaded_by_user_id: string
        }
        Update: {
          carrier_driver_relationship_id?: string | null
          created_at?: string
          driver_user_id?: string
          extracted?: NonNullable<Json>
          file_name?: string
          id?: string
          load_id?: string
          mime_type?: string | null
          recruiter_id?: string | null
          review_status?: string
          reviewed_at?: string | null
          reviewed_by_user_id?: string | null
          size_bytes?: number | null
          storage_path?: string
          uploaded_by_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "load_ratecons_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
        ]
      }
      load_stops: {
        Row: {
          assistant_delegate_id: string | null
          created_at: string
          created_by_user_id: string | null
          detention_minutes: number | null
          id: string
          load_id: string
          location: string
          stop_date: string | null
          stop_order: number
          stop_type: string
          updated_at: string
          updated_by_user_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assistant_delegate_id?: string | null
          created_at?: string
          created_by_user_id?: string | null
          detention_minutes?: number | null
          id?: string
          load_id: string
          location: string
          stop_date?: string | null
          stop_order: number
          stop_type?: string
          updated_at?: string
          updated_by_user_id?: string | null
          user_id: string
        }
        Update: {
          assistant_delegate_id?: string | null
          created_at?: string
          created_by_user_id?: string | null
          detention_minutes?: number | null
          id?: string
          load_id?: string
          location?: string
          stop_date?: string | null
          stop_order?: number
          stop_type?: string
          updated_at?: string
          updated_by_user_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "load_stops_assistant_delegate_id_fkey"
            columns: ["assistant_delegate_id"]
            isOneToOne: false
            referencedRelation: "driver_assistants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "load_stops_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
        ]
      }
      loads: {
        Row: {
          accessorials_amount: number | null
          actual_pay_received: number | null
          assistant_delegate_id: string | null
          broker_id: string | null
          broker_name_raw: string | null
          carrier_driver_relationship_id: string | null
          created_at: string
          created_by_user_id: string | null
          deadhead_miles: number
          deadhead_pay_amount: number | null
          deadhead_pay_status: string | null
          deadhead_rate_per_mile: number | null
          detention_fee: number
          driver_responded_at: string | null
          driver_response_note: string | null
          driver_response_status: string | null
          dropoff_date: string | null
          dropoff_location: string
          estimated_pay: number | null
          flat_rate_amount: number | null
          fuel_surcharge_amount: number | null
          gross_revenue: number | null
          hourly_rate: number | null
          id: string
          invoice_submitted_date: string | null
          lifecycle_stage: string | null
          lifecycle_updated_at: string | null
          linehaul_amount: number | null
          load_date: string
          load_reference: string | null
          loaded_miles: number
          notes: string | null
          origin_channel: string
          other_fees: number
          overtime_hours: number | null
          paid_date: string | null
          paid_stop_count: number | null
          pay_model: string | null
          pay_percentage: number | null
          payment_due_date: string | null
          payment_notes: string | null
          payment_status: string
          per_stop_amount: number | null
          pickup_location: string
          pod_submitted_date: string | null
          rate_per_mile: number
          regular_hours: number | null
          short_paid_amount: number | null
          status: string
          total_miles: number | null
          updated_at: string
          updated_by_user_id: string | null
          user_id: string
          wait_fee: number
        }
        ComputedFields: never
        Insert: {
          accessorials_amount?: number | null
          actual_pay_received?: number | null
          assistant_delegate_id?: string | null
          broker_id?: string | null
          broker_name_raw?: string | null
          carrier_driver_relationship_id?: string | null
          created_at?: string
          created_by_user_id?: string | null
          deadhead_miles?: number
          deadhead_pay_amount?: number | null
          deadhead_pay_status?: string | null
          deadhead_rate_per_mile?: number | null
          detention_fee?: number
          driver_responded_at?: string | null
          driver_response_note?: string | null
          driver_response_status?: string | null
          dropoff_date?: string | null
          dropoff_location: string
          estimated_pay?: number | null
          flat_rate_amount?: number | null
          fuel_surcharge_amount?: number | null
          gross_revenue?: number | null
          hourly_rate?: number | null
          id?: string
          invoice_submitted_date?: string | null
          lifecycle_stage?: string | null
          lifecycle_updated_at?: string | null
          linehaul_amount?: number | null
          load_date: string
          load_reference?: string | null
          loaded_miles?: number
          notes?: string | null
          origin_channel?: string
          other_fees?: number
          overtime_hours?: number | null
          paid_date?: string | null
          paid_stop_count?: number | null
          pay_model?: string | null
          pay_percentage?: number | null
          payment_due_date?: string | null
          payment_notes?: string | null
          payment_status?: string
          per_stop_amount?: number | null
          pickup_location: string
          pod_submitted_date?: string | null
          rate_per_mile?: number
          regular_hours?: number | null
          short_paid_amount?: number | null
          status?: string
          total_miles?: number | null
          updated_at?: string
          updated_by_user_id?: string | null
          user_id: string
          wait_fee?: number
        }
        Update: {
          accessorials_amount?: number | null
          actual_pay_received?: number | null
          assistant_delegate_id?: string | null
          broker_id?: string | null
          broker_name_raw?: string | null
          carrier_driver_relationship_id?: string | null
          created_at?: string
          created_by_user_id?: string | null
          deadhead_miles?: number
          deadhead_pay_amount?: number | null
          deadhead_pay_status?: string | null
          deadhead_rate_per_mile?: number | null
          detention_fee?: number
          driver_responded_at?: string | null
          driver_response_note?: string | null
          driver_response_status?: string | null
          dropoff_date?: string | null
          dropoff_location?: string
          estimated_pay?: number | null
          flat_rate_amount?: number | null
          fuel_surcharge_amount?: number | null
          gross_revenue?: number | null
          hourly_rate?: number | null
          id?: string
          invoice_submitted_date?: string | null
          lifecycle_stage?: string | null
          lifecycle_updated_at?: string | null
          linehaul_amount?: number | null
          load_date?: string
          load_reference?: string | null
          loaded_miles?: number
          notes?: string | null
          origin_channel?: string
          other_fees?: number
          overtime_hours?: number | null
          paid_date?: string | null
          paid_stop_count?: number | null
          pay_model?: string | null
          pay_percentage?: number | null
          payment_due_date?: string | null
          payment_notes?: string | null
          payment_status?: string
          per_stop_amount?: number | null
          pickup_location?: string
          pod_submitted_date?: string | null
          rate_per_mile?: number
          regular_hours?: number | null
          short_paid_amount?: number | null
          status?: string
          total_miles?: number | null
          updated_at?: string
          updated_by_user_id?: string | null
          user_id?: string
          wait_fee?: number
        }
        Relationships: [
          {
            foreignKeyName: "loads_assistant_delegate_id_fkey"
            columns: ["assistant_delegate_id"]
            isOneToOne: false
            referencedRelation: "driver_assistants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loads_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loads_carrier_driver_relationship_id_fkey"
            columns: ["carrier_driver_relationship_id"]
            isOneToOne: false
            referencedRelation: "carrier_driver_relationships"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_user_restrictions: {
        Row: {
          admin_note: string | null
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          reason_code: string | null
          restriction: string
          scope: string
          starts_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          reason_code?: string | null
          restriction: string
          scope: string
          starts_at?: string
          user_id: string
        }
        Update: {
          admin_note?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          reason_code?: string | null
          restriction?: string
          scope?: string
          starts_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notification_dedupe: {
        Row: {
          created_at: string
          dedupe_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dedupe_key: string
        }
        Update: {
          created_at?: string
          dedupe_key?: string
        }
        Relationships: []
      }
      notification_preferences: {
        Row: {
          agency_events: boolean
          application_events: boolean
          assistant_events: boolean
          contact_request_events: boolean
          contract_events: boolean
          conversation_events: boolean
          created_at: string
          email_enabled: boolean
          id: string
          in_app_enabled: boolean
          job_match_events: boolean
          load_events: boolean
          recruiter_status_events: boolean
          settlement_events: boolean
          telegram_enabled: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agency_events?: boolean
          application_events?: boolean
          assistant_events?: boolean
          contact_request_events?: boolean
          contract_events?: boolean
          conversation_events?: boolean
          created_at?: string
          email_enabled?: boolean
          id?: string
          in_app_enabled?: boolean
          job_match_events?: boolean
          load_events?: boolean
          recruiter_status_events?: boolean
          settlement_events?: boolean
          telegram_enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          agency_events?: boolean
          application_events?: boolean
          assistant_events?: boolean
          contact_request_events?: boolean
          contract_events?: boolean
          conversation_events?: boolean
          created_at?: string
          email_enabled?: boolean
          id?: string
          in_app_enabled?: boolean
          job_match_events?: boolean
          load_events?: boolean
          recruiter_status_events?: boolean
          settlement_events?: boolean
          telegram_enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          payload: NonNullable<Json>
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      operating_metrics: {
        Row: {
          created_at: string
          id: string
          last_recomputed_at: string | null
          rolling_cost_per_mile: number
          rolling_deadhead_pct: number
          rolling_fuel_cost_per_mile: number
          rolling_margin_pct: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_recomputed_at?: string | null
          rolling_cost_per_mile?: number
          rolling_deadhead_pct?: number
          rolling_fuel_cost_per_mile?: number
          rolling_margin_pct?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_recomputed_at?: string | null
          rolling_cost_per_mile?: number
          rolling_deadhead_pct?: number
          rolling_fuel_cost_per_mile?: number
          rolling_margin_pct?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      opportunities: {
        Row: {
          actual_benefits: string | null
          admin_review_status: string
          benefits: string | null
          canonical_version: number | null
          carrier_dot_number: string | null
          carrier_mc_number: string | null
          company_name: string
          cpm: number | null
          created_at: string
          deadhead_paid: boolean | null
          description: string | null
          detention_pay: string | null
          dot_mc_verification_status: string | null
          driver_type: string | null
          employment_model: string | null
          equipment_year: string | null
          escrow_amount: number | null
          escrow_amount_frequency: string | null
          escrow_required: boolean
          escrow_required_state: string | null
          estimated_deadhead_miles: number | null
          estimated_loaded_miles: number | null
          estimated_weekly_gross: number | null
          estimated_weekly_miles: number | null
          expires_at: string | null
          featured: boolean
          flat_weekly_pay: number | null
          forced_dispatch: boolean | null
          fuel_paid_by: string | null
          hiring_city: string | null
          hiring_state: string | null
          hiring_states: string[]
          home_time: string | null
          id: string
          insurance_deduction_frequency: string | null
          insurance_deductions: number | null
          last_confirmed_at: string | null
          layover_pay: string | null
          lease_payment: number | null
          lease_payment_frequency: string | null
          maintenance_deduction_frequency: string | null
          maintenance_deductions: number | null
          min_years_experience: number | null
          mixed_pay_components: NonNullable<Json>
          other_deduction_frequency: string | null
          other_deductions: number | null
          other_pay_method_label: string | null
          other_weekly_gross: number | null
          pay_model: string | null
          percentage_basis_label: string | null
          percentage_pay: number | null
          percentage_weekly_revenue_basis: number | null
          pets_allowed: boolean | null
          published_at: string | null
          recruiter_id: string
          required_cdl_class: string | null
          required_endorsements: string[]
          requirements: string | null
          riders_allowed: boolean | null
          route_type: string | null
          salary_amount: number | null
          salary_frequency: string | null
          sign_on_bonus: number | null
          status: string
          team_configuration: string | null
          title: string
          trailer_type: string | null
          transparency_confirmed: boolean
          typical_lanes: string | null
          updated_at: string
          view_count: number
          opportunity_publication_blockers: string[] | null
        }
        ComputedFields: "opportunity_publication_blockers"
        Insert: {
          actual_benefits?: string | null
          admin_review_status?: string
          benefits?: string | null
          canonical_version?: number | null
          carrier_dot_number?: string | null
          carrier_mc_number?: string | null
          company_name: string
          cpm?: number | null
          created_at?: string
          deadhead_paid?: boolean | null
          description?: string | null
          detention_pay?: string | null
          dot_mc_verification_status?: string | null
          driver_type?: string | null
          employment_model?: string | null
          equipment_year?: string | null
          escrow_amount?: number | null
          escrow_amount_frequency?: string | null
          escrow_required?: boolean
          escrow_required_state?: string | null
          estimated_deadhead_miles?: number | null
          estimated_loaded_miles?: number | null
          estimated_weekly_gross?: number | null
          estimated_weekly_miles?: number | null
          expires_at?: string | null
          featured?: boolean
          flat_weekly_pay?: number | null
          forced_dispatch?: boolean | null
          fuel_paid_by?: string | null
          hiring_city?: string | null
          hiring_state?: string | null
          hiring_states?: string[]
          home_time?: string | null
          id?: string
          insurance_deduction_frequency?: string | null
          insurance_deductions?: number | null
          last_confirmed_at?: string | null
          layover_pay?: string | null
          lease_payment?: number | null
          lease_payment_frequency?: string | null
          maintenance_deduction_frequency?: string | null
          maintenance_deductions?: number | null
          min_years_experience?: number | null
          mixed_pay_components?: NonNullable<Json>
          other_deduction_frequency?: string | null
          other_deductions?: number | null
          other_pay_method_label?: string | null
          other_weekly_gross?: number | null
          pay_model?: string | null
          percentage_basis_label?: string | null
          percentage_pay?: number | null
          percentage_weekly_revenue_basis?: number | null
          pets_allowed?: boolean | null
          published_at?: string | null
          recruiter_id: string
          required_cdl_class?: string | null
          required_endorsements?: string[]
          requirements?: string | null
          riders_allowed?: boolean | null
          route_type?: string | null
          salary_amount?: number | null
          salary_frequency?: string | null
          sign_on_bonus?: number | null
          status?: string
          team_configuration?: string | null
          title: string
          trailer_type?: string | null
          transparency_confirmed?: boolean
          typical_lanes?: string | null
          updated_at?: string
          view_count?: number
        }
        Update: {
          actual_benefits?: string | null
          admin_review_status?: string
          benefits?: string | null
          canonical_version?: number | null
          carrier_dot_number?: string | null
          carrier_mc_number?: string | null
          company_name?: string
          cpm?: number | null
          created_at?: string
          deadhead_paid?: boolean | null
          description?: string | null
          detention_pay?: string | null
          dot_mc_verification_status?: string | null
          driver_type?: string | null
          employment_model?: string | null
          equipment_year?: string | null
          escrow_amount?: number | null
          escrow_amount_frequency?: string | null
          escrow_required?: boolean
          escrow_required_state?: string | null
          estimated_deadhead_miles?: number | null
          estimated_loaded_miles?: number | null
          estimated_weekly_gross?: number | null
          estimated_weekly_miles?: number | null
          expires_at?: string | null
          featured?: boolean
          flat_weekly_pay?: number | null
          forced_dispatch?: boolean | null
          fuel_paid_by?: string | null
          hiring_city?: string | null
          hiring_state?: string | null
          hiring_states?: string[]
          home_time?: string | null
          id?: string
          insurance_deduction_frequency?: string | null
          insurance_deductions?: number | null
          last_confirmed_at?: string | null
          layover_pay?: string | null
          lease_payment?: number | null
          lease_payment_frequency?: string | null
          maintenance_deduction_frequency?: string | null
          maintenance_deductions?: number | null
          min_years_experience?: number | null
          mixed_pay_components?: NonNullable<Json>
          other_deduction_frequency?: string | null
          other_deductions?: number | null
          other_pay_method_label?: string | null
          other_weekly_gross?: number | null
          pay_model?: string | null
          percentage_basis_label?: string | null
          percentage_pay?: number | null
          percentage_weekly_revenue_basis?: number | null
          pets_allowed?: boolean | null
          published_at?: string | null
          recruiter_id?: string
          required_cdl_class?: string | null
          required_endorsements?: string[]
          requirements?: string | null
          riders_allowed?: boolean | null
          route_type?: string | null
          salary_amount?: number | null
          salary_frequency?: string | null
          sign_on_bonus?: number | null
          status?: string
          team_configuration?: string | null
          title?: string
          trailer_type?: string | null
          transparency_confirmed?: boolean
          typical_lanes?: string | null
          updated_at?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunity_alert_prefs: {
        Row: {
          alerts_enabled: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alerts_enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          alerts_enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      opportunity_application_status_history: {
        Row: {
          application_id: string
          changed_at: string
          changed_by: string | null
          id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          changed_at?: string
          changed_by?: string | null
          id?: string
          status: string
        }
        Update: {
          application_id?: string
          changed_at?: string
          changed_by?: string | null
          id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunity_application_status_history_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "opportunity_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunity_applications: {
        Row: {
          application_type: string
          contact_sharing_consent: boolean
          contact_sharing_consent_at: string | null
          created_at: string
          decline_reason: string | null
          driver_email_snapshot: string | null
          driver_phone_snapshot: string | null
          driver_profile_id: string | null
          driver_user_id: string
          follow_up_at: string | null
          id: string
          idempotency_key: string | null
          is_legacy: boolean
          message: string | null
          opportunity_id: string
          preferred_contact_method: string | null
          recruiter_id: string
          referral_consent: boolean
          referral_id: string | null
          share_ref_user_id: string | null
          share_source: string | null
          snapshot_version: number
          status: string
          submission_snapshot: NonNullable<Json>
          submitted_at: string | null
          updated_at: string
          withdrawn_at: string | null
        }
        ComputedFields: never
        Insert: {
          application_type?: string
          contact_sharing_consent?: boolean
          contact_sharing_consent_at?: string | null
          created_at?: string
          decline_reason?: string | null
          driver_email_snapshot?: string | null
          driver_phone_snapshot?: string | null
          driver_profile_id?: string | null
          driver_user_id: string
          follow_up_at?: string | null
          id?: string
          idempotency_key?: string | null
          is_legacy?: boolean
          message?: string | null
          opportunity_id: string
          preferred_contact_method?: string | null
          recruiter_id: string
          referral_consent?: boolean
          referral_id?: string | null
          share_ref_user_id?: string | null
          share_source?: string | null
          snapshot_version?: number
          status?: string
          submission_snapshot?: NonNullable<Json>
          submitted_at?: string | null
          updated_at?: string
          withdrawn_at?: string | null
        }
        Update: {
          application_type?: string
          contact_sharing_consent?: boolean
          contact_sharing_consent_at?: string | null
          created_at?: string
          decline_reason?: string | null
          driver_email_snapshot?: string | null
          driver_phone_snapshot?: string | null
          driver_profile_id?: string | null
          driver_user_id?: string
          follow_up_at?: string | null
          id?: string
          idempotency_key?: string | null
          is_legacy?: boolean
          message?: string | null
          opportunity_id?: string
          preferred_contact_method?: string | null
          recruiter_id?: string
          referral_consent?: boolean
          referral_id?: string | null
          share_ref_user_id?: string | null
          share_source?: string | null
          snapshot_version?: number
          status?: string
          submission_snapshot?: NonNullable<Json>
          submitted_at?: string | null
          updated_at?: string
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "opportunity_applications_driver_profile_id_fkey"
            columns: ["driver_profile_id"]
            isOneToOne: false
            referencedRelation: "driver_opportunity_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_applications_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_applications_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_applications_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "driver_referrals"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunity_offers: {
        Row: {
          accepted_at: string | null
          application_id: string
          canceled_at: string | null
          contingencies: string | null
          created_at: string
          created_by: string | null
          declined_at: string | null
          driver_user_id: string
          equipment_summary: string | null
          estimated_weekly_amount: number | null
          expired_at: string | null
          expires_at: string | null
          home_time_terms: string | null
          id: string
          opportunity_id: string
          orientation_details: string | null
          pay_description: string | null
          proposed_start_date: string | null
          recruiter_id: string
          recruiter_message: string | null
          responded_at: string | null
          route_summary: string | null
          sent_at: string | null
          sent_snapshot: NonNullable<Json>
          snapshot_version: number
          status: string
          superseded_at: string | null
          superseded_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          application_id: string
          canceled_at?: string | null
          contingencies?: string | null
          created_at?: string
          created_by?: string | null
          declined_at?: string | null
          driver_user_id: string
          equipment_summary?: string | null
          estimated_weekly_amount?: number | null
          expired_at?: string | null
          expires_at?: string | null
          home_time_terms?: string | null
          id?: string
          opportunity_id: string
          orientation_details?: string | null
          pay_description?: string | null
          proposed_start_date?: string | null
          recruiter_id: string
          recruiter_message?: string | null
          responded_at?: string | null
          route_summary?: string | null
          sent_at?: string | null
          sent_snapshot?: NonNullable<Json>
          snapshot_version?: number
          status?: string
          superseded_at?: string | null
          superseded_by?: string | null
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          application_id?: string
          canceled_at?: string | null
          contingencies?: string | null
          created_at?: string
          created_by?: string | null
          declined_at?: string | null
          driver_user_id?: string
          equipment_summary?: string | null
          estimated_weekly_amount?: number | null
          expired_at?: string | null
          expires_at?: string | null
          home_time_terms?: string | null
          id?: string
          opportunity_id?: string
          orientation_details?: string | null
          pay_description?: string | null
          proposed_start_date?: string | null
          recruiter_id?: string
          recruiter_message?: string | null
          responded_at?: string | null
          route_summary?: string | null
          sent_at?: string | null
          sent_snapshot?: NonNullable<Json>
          snapshot_version?: number
          status?: string
          superseded_at?: string | null
          superseded_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunity_offers_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "opportunity_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_offers_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_offers_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_offers_superseded_by_fkey"
            columns: ["superseded_by"]
            isOneToOne: false
            referencedRelation: "opportunity_offers"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunity_publication_legacy_snapshot: {
        Row: {
          captured_at: string
          opportunity_ids: string[]
          snapshot_key: string
        }
        ComputedFields: never
        Insert: {
          captured_at?: string
          opportunity_ids: string[]
          snapshot_key: string
        }
        Update: {
          captured_at?: string
          opportunity_ids?: string[]
          snapshot_key?: string
        }
        Relationships: []
      }
      opportunity_reports: {
        Row: {
          admin_notes: string | null
          created_at: string
          details: string | null
          id: string
          opportunity_id: string | null
          reason: string
          recruiter_id: string | null
          reporter_user_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          created_at?: string
          details?: string | null
          id?: string
          opportunity_id?: string | null
          reason: string
          recruiter_id?: string | null
          reporter_user_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          created_at?: string
          details?: string | null
          id?: string
          opportunity_id?: string | null
          reason?: string
          recruiter_id?: string | null
          reporter_user_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunity_reports_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_reports_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_qa_sessions: {
        Row: {
          created_at: string
          domain: string
          enabled: boolean
          expires_at: string
          persona: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          domain: string
          enabled?: boolean
          expires_at: string
          persona: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          domain?: string
          enabled?: boolean
          expires_at?: string
          persona?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      parking_favorites: {
        Row: {
          created_at: string
          id: string
          parking_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          parking_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          parking_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "parking_favorites_parking_id_fkey"
            columns: ["parking_id"]
            isOneToOne: false
            referencedRelation: "parking_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      parking_locations: {
        Row: {
          address: string | null
          created_at: string
          created_by: string | null
          id: string
          is_paid: boolean
          latitude: number
          longitude: number
          name: string
          overnight_allowed: boolean
          total_spots: number | null
          truck_friendly: boolean
          type: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_paid?: boolean
          latitude: number
          longitude: number
          name: string
          overnight_allowed?: boolean
          total_spots?: number | null
          truck_friendly?: boolean
          type?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_paid?: boolean
          latitude?: number
          longitude?: number
          name?: string
          overnight_allowed?: boolean
          total_spots?: number | null
          truck_friendly?: boolean
          type?: string
        }
        Relationships: []
      }
      parking_reports: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          parking_id: string
          report_hour_bucket: string
          safety_rating: number | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          parking_id: string
          report_hour_bucket: string
          safety_rating?: number | null
          status: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          parking_id?: string
          report_hour_bucket?: string
          safety_rating?: number | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "parking_reports_parking_id_fkey"
            columns: ["parking_id"]
            isOneToOne: false
            referencedRelation: "parking_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      parking_verifications: {
        Row: {
          created_at: string
          id: string
          parking_id: string
          user_id: string
          verification_hour_bucket: string
          verified_status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          parking_id: string
          user_id: string
          verification_hour_bucket?: string
          verified_status: string
        }
        Update: {
          created_at?: string
          id?: string
          parking_id?: string
          user_id?: string
          verification_hour_bucket?: string
          verified_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "parking_verifications_parking_id_fkey"
            columns: ["parking_id"]
            isOneToOne: false
            referencedRelation: "parking_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      parse_usage: {
        Row: {
          id: string
          used_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          used_at?: string
          user_id: string
        }
        Update: {
          id?: string
          used_at?: string
          user_id?: string
        }
        Relationships: []
      }
      plan_pause_events: {
        Row: {
          created_at: string
          id: string
          paused_count: number
          plan_limit: number
          recruiter_id: string
          skipped_count: number
          skipped_opportunity_ids: string[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          paused_count?: number
          plan_limit: number
          recruiter_id: string
          skipped_count?: number
          skipped_opportunity_ids?: string[]
        }
        Update: {
          created_at?: string
          id?: string
          paused_count?: number
          plan_limit?: number
          recruiter_id?: string
          skipped_count?: number
          skipped_opportunity_ids?: string[]
        }
        Relationships: []
      }
      plan_trials: {
        Row: {
          created_at: string
          ends_at: string
          family: string
          id: string
          plan_key: string
          started_at: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at: string
          family: string
          id?: string
          plan_key: string
          started_at?: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          family?: string
          id?: string
          plan_key?: string
          started_at?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      platform_referrals: {
        Row: {
          created_at: string
          credit_amount_cents: number | null
          credit_applied_at: string | null
          id: string
          paid_at: string | null
          plan_family: string
          referred_email: string
          referred_user_id: string | null
          referrer_user_id: string
          signed_up_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credit_amount_cents?: number | null
          credit_applied_at?: string | null
          id?: string
          paid_at?: string | null
          plan_family: string
          referred_email: string
          referred_user_id?: string | null
          referrer_user_id: string
          signed_up_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          credit_amount_cents?: number | null
          credit_applied_at?: string | null
          id?: string
          paid_at?: string | null
          plan_family?: string
          referred_email?: string
          referred_user_id?: string | null
          referrer_user_id?: string
          signed_up_at?: string | null
          status?: string
        }
        Relationships: []
      }
      professional_profiles: {
        Row: {
          availability: string
          bio: string | null
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          display_name: string
          professional_title: string | null
          service_areas: string[]
          services: string[]
          share_contact_details: boolean
          updated_at: string
          user_id: string
          visibility: string
          years_experience: number | null
        }
        ComputedFields: never
        Insert: {
          availability?: string
          bio?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          display_name: string
          professional_title?: string | null
          service_areas?: string[]
          services?: string[]
          share_contact_details?: boolean
          updated_at?: string
          user_id: string
          visibility?: string
          years_experience?: number | null
        }
        Update: {
          availability?: string
          bio?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          display_name?: string
          professional_title?: string | null
          service_areas?: string[]
          services?: string[]
          share_contact_details?: boolean
          updated_at?: string
          user_id?: string
          visibility?: string
          years_experience?: number | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          driver_handle: string | null
          handle_emoji: string | null
          handle_public: boolean
          id: string
          intended_role: string
          last_seen_release_id: string | null
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          subscription_expires_at: string | null
          subscription_plan: string | null
          subscription_status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          driver_handle?: string | null
          handle_emoji?: string | null
          handle_public?: boolean
          id?: string
          intended_role?: string
          last_seen_release_id?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          subscription_expires_at?: string | null
          subscription_plan?: string | null
          subscription_status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          driver_handle?: string | null
          handle_emoji?: string | null
          handle_public?: boolean
          id?: string
          intended_role?: string
          last_seen_release_id?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          subscription_expires_at?: string | null
          subscription_plan?: string | null
          subscription_status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      qa_fixture_roots: {
        Row: {
          active: boolean
          created_at: string
          note: string | null
          qa_owner_user_id: string
          registered_by_user_id: string
          revoked_at: string | null
          root_id: string
          root_kind: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          note?: string | null
          qa_owner_user_id: string
          registered_by_user_id: string
          revoked_at?: string | null
          root_id: string
          root_kind: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          note?: string | null
          qa_owner_user_id?: string
          registered_by_user_id?: string
          revoked_at?: string | null
          root_id?: string
          root_kind?: string
          updated_at?: string
        }
        Relationships: []
      }
      qa_opportunity_test_access: {
        Row: {
          driver_user_id: string
          expires_at: string
          granted_at: string
          opportunity_id: string
          qa_owner_user_id: string
          revoked_at: string | null
        }
        ComputedFields: never
        Insert: {
          driver_user_id: string
          expires_at: string
          granted_at: string
          opportunity_id: string
          qa_owner_user_id: string
          revoked_at?: string | null
        }
        Update: {
          driver_user_id?: string
          expires_at?: string
          granted_at?: string
          opportunity_id?: string
          qa_owner_user_id?: string
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qa_opportunity_test_access_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
        ]
      }
      recruiter_billing_profiles: {
        Row: {
          active_opportunity_limit: number
          created_at: string
          current_period_end: string | null
          id: string
          plan: string
          recruiter_id: string
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_opportunity_limit?: number
          created_at?: string
          current_period_end?: string | null
          id?: string
          plan?: string
          recruiter_id: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          active_opportunity_limit?: number
          created_at?: string
          current_period_end?: string | null
          id?: string
          plan?: string
          recruiter_id?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recruiter_billing_profiles_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recruiter_checkout_intents: {
        Row: {
          checkout_expires_at: string | null
          checkout_url: string | null
          claim_token: string | null
          created_at: string
          generation: number
          id: string
          last_error_code: string | null
          lease_expires_at: string | null
          plan: string
          recruiter_id: string
          state: string
          stripe_checkout_session_id: string | null
          stripe_customer_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          checkout_expires_at?: string | null
          checkout_url?: string | null
          claim_token?: string | null
          created_at?: string
          generation?: number
          id?: string
          last_error_code?: string | null
          lease_expires_at?: string | null
          plan: string
          recruiter_id: string
          state: string
          stripe_checkout_session_id?: string | null
          stripe_customer_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          checkout_expires_at?: string | null
          checkout_url?: string | null
          claim_token?: string | null
          created_at?: string
          generation?: number
          id?: string
          last_error_code?: string | null
          lease_expires_at?: string | null
          plan?: string
          recruiter_id?: string
          state?: string
          stripe_checkout_session_id?: string | null
          stripe_customer_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recruiter_checkout_intents_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: true
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recruiter_contact_attempts: {
        Row: {
          actor_user_id: string
          application_id: string | null
          channel: string
          created_at: string
          driver_user_id: string
          id: string
          kind: string
          recruiter_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          application_id?: string | null
          channel?: string
          created_at?: string
          driver_user_id: string
          id?: string
          kind: string
          recruiter_id: string
        }
        Update: {
          actor_user_id?: string
          application_id?: string | null
          channel?: string
          created_at?: string
          driver_user_id?: string
          id?: string
          kind?: string
          recruiter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recruiter_contact_attempts_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "opportunity_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recruiter_contact_attempts_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recruiter_contact_requests: {
        Row: {
          application_id: string
          created_at: string
          driver_note: string | null
          driver_user_id: string
          id: string
          recruiter_note: string | null
          recruiter_user_id: string
          responded_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          created_at?: string
          driver_note?: string | null
          driver_user_id: string
          id?: string
          recruiter_note?: string | null
          recruiter_user_id: string
          responded_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          application_id?: string
          created_at?: string
          driver_note?: string | null
          driver_user_id?: string
          id?: string
          recruiter_note?: string | null
          recruiter_user_id?: string
          responded_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recruiter_contact_requests_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "opportunity_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      recruiter_member_audit_log: {
        Row: {
          actor_user_id: string | null
          created_at: string
          event_type: string
          id: string
          invite_email: string | null
          member_id: string | null
          metadata: NonNullable<Json>
          recruiter_id: string
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          invite_email?: string | null
          member_id?: string | null
          metadata?: NonNullable<Json>
          recruiter_id: string
          target_user_id?: string | null
        }
        Update: {
          actor_user_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          invite_email?: string | null
          member_id?: string | null
          metadata?: NonNullable<Json>
          recruiter_id?: string
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recruiter_member_audit_log_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "recruiter_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recruiter_member_audit_log_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recruiter_members: {
        Row: {
          accepted_at: string | null
          created_at: string
          id: string
          invite_email: string
          invite_expires_at: string | null
          invite_token_hash: string | null
          invited_at: string
          invited_by_user_id: string | null
          member_user_id: string | null
          permissions: NonNullable<Json>
          recruiter_id: string
          revoked_at: string | null
          revoked_by_user_id: string | null
          role: Database["public"]["Enums"]["recruiter_member_role"]
          status: Database["public"]["Enums"]["recruiter_member_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          id?: string
          invite_email: string
          invite_expires_at?: string | null
          invite_token_hash?: string | null
          invited_at?: string
          invited_by_user_id?: string | null
          member_user_id?: string | null
          permissions?: NonNullable<Json>
          recruiter_id: string
          revoked_at?: string | null
          revoked_by_user_id?: string | null
          role?: Database["public"]["Enums"]["recruiter_member_role"]
          status?: Database["public"]["Enums"]["recruiter_member_status"]
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          id?: string
          invite_email?: string
          invite_expires_at?: string | null
          invite_token_hash?: string | null
          invited_at?: string
          invited_by_user_id?: string | null
          member_user_id?: string | null
          permissions?: NonNullable<Json>
          recruiter_id?: string
          revoked_at?: string | null
          revoked_by_user_id?: string | null
          role?: Database["public"]["Enums"]["recruiter_member_role"]
          status?: Database["public"]["Enums"]["recruiter_member_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recruiter_members_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recruiter_outreach_status: {
        Row: {
          admin_note: string | null
          closed_at: string | null
          created_at: string
          created_by: string | null
          follow_up_at: string | null
          id: string
          last_contacted_at: string | null
          last_copied_at: string | null
          last_template_key: string | null
          last_template_label: string | null
          priority: string
          recruiter_profile_id: string
          recruiter_user_id: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          follow_up_at?: string | null
          id?: string
          last_contacted_at?: string | null
          last_copied_at?: string | null
          last_template_key?: string | null
          last_template_label?: string | null
          priority?: string
          recruiter_profile_id: string
          recruiter_user_id?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          admin_note?: string | null
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          follow_up_at?: string | null
          id?: string
          last_contacted_at?: string | null
          last_copied_at?: string | null
          last_template_key?: string | null
          last_template_label?: string | null
          priority?: string
          recruiter_profile_id?: string
          recruiter_user_id?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recruiter_outreach_status_recruiter_profile_id_fkey"
            columns: ["recruiter_profile_id"]
            isOneToOne: true
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recruiter_profiles: {
        Row: {
          admin_notes: string | null
          company_address: string | null
          company_city: string | null
          company_name: string
          company_phone: string | null
          company_state: string | null
          company_type: string | null
          company_website: string | null
          created_at: string
          dispatch_week_start_day: string
          dot_mc_checked_by: string | null
          dot_mc_verification_note: string | null
          dot_mc_verification_status: string
          dot_mc_verified_at: string | null
          dot_number: string | null
          driver_types_hired: string[]
          equipment_types: string[]
          hiring_states: string[]
          id: string
          legacy_terms_grandfathered_at: string | null
          mc_number: string | null
          pay_period_anchor_date: string | null
          pay_period_cadence: string
          posting_terms_accepted_at: string | null
          posting_terms_version: string | null
          recruiter_email: string | null
          recruiter_name: string
          recruiter_phone: string | null
          status: string
          updated_at: string
          user_id: string
          verification_status: string
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          company_address?: string | null
          company_city?: string | null
          company_name: string
          company_phone?: string | null
          company_state?: string | null
          company_type?: string | null
          company_website?: string | null
          created_at?: string
          dispatch_week_start_day?: string
          dot_mc_checked_by?: string | null
          dot_mc_verification_note?: string | null
          dot_mc_verification_status?: string
          dot_mc_verified_at?: string | null
          dot_number?: string | null
          driver_types_hired?: string[]
          equipment_types?: string[]
          hiring_states?: string[]
          id?: string
          legacy_terms_grandfathered_at?: string | null
          mc_number?: string | null
          pay_period_anchor_date?: string | null
          pay_period_cadence?: string
          posting_terms_accepted_at?: string | null
          posting_terms_version?: string | null
          recruiter_email?: string | null
          recruiter_name: string
          recruiter_phone?: string | null
          status?: string
          updated_at?: string
          user_id: string
          verification_status?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          admin_notes?: string | null
          company_address?: string | null
          company_city?: string | null
          company_name?: string
          company_phone?: string | null
          company_state?: string | null
          company_type?: string | null
          company_website?: string | null
          created_at?: string
          dispatch_week_start_day?: string
          dot_mc_checked_by?: string | null
          dot_mc_verification_note?: string | null
          dot_mc_verification_status?: string
          dot_mc_verified_at?: string | null
          dot_number?: string | null
          driver_types_hired?: string[]
          equipment_types?: string[]
          hiring_states?: string[]
          id?: string
          legacy_terms_grandfathered_at?: string | null
          mc_number?: string | null
          pay_period_anchor_date?: string | null
          pay_period_cadence?: string
          posting_terms_accepted_at?: string | null
          posting_terms_version?: string | null
          recruiter_email?: string | null
          recruiter_name?: string
          recruiter_phone?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          verification_status?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: []
      }
      recruiter_proof_profiles: {
        Row: {
          created_at: string
          headline: string | null
          is_public: boolean
          recruiter_id: string
          sections: NonNullable<Json>
          share_enabled: boolean
          share_slug: string | null
          share_token_hash: string | null
          show_dot_mc: boolean
          show_location: boolean
          updated_at: string
          updated_by_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          headline?: string | null
          is_public?: boolean
          recruiter_id: string
          sections?: NonNullable<Json>
          share_enabled?: boolean
          share_slug?: string | null
          share_token_hash?: string | null
          show_dot_mc?: boolean
          show_location?: boolean
          updated_at?: string
          updated_by_user_id?: string | null
        }
        Update: {
          created_at?: string
          headline?: string | null
          is_public?: boolean
          recruiter_id?: string
          sections?: NonNullable<Json>
          share_enabled?: boolean
          share_slug?: string | null
          share_token_hash?: string | null
          show_dot_mc?: boolean
          show_location?: boolean
          updated_at?: string
          updated_by_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recruiter_proof_profiles_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: true
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recruiter_referral_settings: {
        Row: {
          bonus_amount: number | null
          bonus_terms: string | null
          created_at: string
          external_payment_disclaimer: string
          id: string
          payment_trigger: string | null
          recruiter_id: string
          referral_bonus_enabled: boolean
          updated_at: string
          waiting_period_days: number | null
        }
        ComputedFields: never
        Insert: {
          bonus_amount?: number | null
          bonus_terms?: string | null
          created_at?: string
          external_payment_disclaimer?: string
          id?: string
          payment_trigger?: string | null
          recruiter_id: string
          referral_bonus_enabled?: boolean
          updated_at?: string
          waiting_period_days?: number | null
        }
        Update: {
          bonus_amount?: number | null
          bonus_terms?: string | null
          created_at?: string
          external_payment_disclaimer?: string
          id?: string
          payment_trigger?: string | null
          recruiter_id?: string
          referral_bonus_enabled?: boolean
          updated_at?: string
          waiting_period_days?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "recruiter_referral_settings_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: true
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recruiter_review_reports: {
        Row: {
          created_at: string
          details: string | null
          id: string
          reason: string
          reporter_user_id: string
          review_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          reporter_user_id: string
          review_id: string
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          reporter_user_id?: string
          review_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recruiter_review_reports_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "recruiter_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      recruiter_reviews: {
        Row: {
          anonymous: boolean
          application_id: string
          body: string
          company_rating: number | null
          company_resolution_claimed_at: string | null
          company_resolution_claimed_by: string | null
          company_responded_at: string | null
          company_responded_by: string | null
          company_response: string | null
          created_at: string
          display_name_snapshot: string | null
          driver_updated_at: string | null
          driver_user_id: string
          exit_attested_at: string | null
          hire_started_at: string | null
          id: string
          last_reported_at: string | null
          milestone: string
          moderated_at: string | null
          moderated_by: string | null
          moderation_note: string | null
          moderation_outcome: string | null
          moderation_reason_category: string | null
          moderation_status: string
          original_body: string | null
          original_company_rating: number | null
          original_rating: number | null
          original_recruiter_rating: number | null
          rating: number
          recruiter_id: string
          recruiter_rating: number | null
          report_count: number
          resolution_status: string
          resolved_at: string | null
          updated_at: string
          withdrawn_at: string | null
        }
        ComputedFields: never
        Insert: {
          anonymous?: boolean
          application_id: string
          body: string
          company_rating?: number | null
          company_resolution_claimed_at?: string | null
          company_resolution_claimed_by?: string | null
          company_responded_at?: string | null
          company_responded_by?: string | null
          company_response?: string | null
          created_at?: string
          display_name_snapshot?: string | null
          driver_updated_at?: string | null
          driver_user_id: string
          exit_attested_at?: string | null
          hire_started_at?: string | null
          id?: string
          last_reported_at?: string | null
          milestone?: string
          moderated_at?: string | null
          moderated_by?: string | null
          moderation_note?: string | null
          moderation_outcome?: string | null
          moderation_reason_category?: string | null
          moderation_status?: string
          original_body?: string | null
          original_company_rating?: number | null
          original_rating?: number | null
          original_recruiter_rating?: number | null
          rating: number
          recruiter_id: string
          recruiter_rating?: number | null
          report_count?: number
          resolution_status?: string
          resolved_at?: string | null
          updated_at?: string
          withdrawn_at?: string | null
        }
        Update: {
          anonymous?: boolean
          application_id?: string
          body?: string
          company_rating?: number | null
          company_resolution_claimed_at?: string | null
          company_resolution_claimed_by?: string | null
          company_responded_at?: string | null
          company_responded_by?: string | null
          company_response?: string | null
          created_at?: string
          display_name_snapshot?: string | null
          driver_updated_at?: string | null
          driver_user_id?: string
          exit_attested_at?: string | null
          hire_started_at?: string | null
          id?: string
          last_reported_at?: string | null
          milestone?: string
          moderated_at?: string | null
          moderated_by?: string | null
          moderation_note?: string | null
          moderation_outcome?: string | null
          moderation_reason_category?: string | null
          moderation_status?: string
          original_body?: string | null
          original_company_rating?: number | null
          original_rating?: number | null
          original_recruiter_rating?: number | null
          rating?: number
          recruiter_id?: string
          recruiter_rating?: number | null
          report_count?: number
          resolution_status?: string
          resolved_at?: string | null
          updated_at?: string
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recruiter_reviews_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "opportunity_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_expense_templates: {
        Row: {
          amount: number
          category: string
          created_at: string
          end_date: string | null
          expense_type: string
          frequency: string
          id: string
          is_active: boolean
          last_generated_date: string | null
          notes: string | null
          pause_reason: string | null
          paused_at: string | null
          resumed_at: string | null
          start_date: string
          status: string
          template_name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: string
          created_at?: string
          end_date?: string | null
          expense_type?: string
          frequency?: string
          id?: string
          is_active?: boolean
          last_generated_date?: string | null
          notes?: string | null
          pause_reason?: string | null
          paused_at?: string | null
          resumed_at?: string | null
          start_date: string
          status?: string
          template_name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          end_date?: string | null
          expense_type?: string
          frequency?: string
          id?: string
          is_active?: boolean
          last_generated_date?: string | null
          notes?: string | null
          pause_reason?: string | null
          paused_at?: string | null
          resumed_at?: string | null
          start_date?: string
          status?: string
          template_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      referral_status_events: {
        Row: {
          actor_id: string | null
          actor_role: string | null
          created_at: string
          id: string
          new_status: string
          note: string | null
          old_status: string | null
          referral_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: string
          new_status: string
          note?: string | null
          old_status?: string | null
          referral_id: string
        }
        Update: {
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: string
          new_status?: string
          note?: string | null
          old_status?: string | null
          referral_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_status_events_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "driver_referrals"
            referencedColumns: ["id"]
          },
        ]
      }
      resource_articles: {
        Row: {
          ai_generation_prompt: string | null
          approval_status: string
          author_name: string | null
          content: string
          created_at: string
          created_by: string | null
          excerpt: string | null
          generated_by_ai: boolean
          id: string
          meta_description: string
          published_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          seo_title: string
          slug: string
          status: string
          title: string
          topic_cluster: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_generation_prompt?: string | null
          approval_status?: string
          author_name?: string | null
          content?: string
          created_at?: string
          created_by?: string | null
          excerpt?: string | null
          generated_by_ai?: boolean
          id?: string
          meta_description?: string
          published_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          seo_title?: string
          slug: string
          status?: string
          title: string
          topic_cluster?: string
          updated_at?: string
        }
        Update: {
          ai_generation_prompt?: string | null
          approval_status?: string
          author_name?: string | null
          content?: string
          created_at?: string
          created_by?: string | null
          excerpt?: string | null
          generated_by_ai?: boolean
          id?: string
          meta_description?: string
          published_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          seo_title?: string
          slug?: string
          status?: string
          title?: string
          topic_cluster?: string
          updated_at?: string
        }
        Relationships: []
      }
      safety_cancel_notes: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          load_id: string
          reason: string
          recruiter_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          load_id: string
          reason: string
          recruiter_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          load_id?: string
          reason?: string
          recruiter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "safety_cancel_notes_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      safety_driver_expiry: {
        Row: {
          annual_review_expiry: string | null
          cdl_expiry: string | null
          created_at: string
          created_by: string | null
          driver_name: string
          id: string
          medical_expiry: string | null
          recruiter_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          annual_review_expiry?: string | null
          cdl_expiry?: string | null
          created_at?: string
          created_by?: string | null
          driver_name: string
          id?: string
          medical_expiry?: string | null
          recruiter_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          annual_review_expiry?: string | null
          cdl_expiry?: string | null
          created_at?: string
          created_by?: string | null
          driver_name?: string
          id?: string
          medical_expiry?: string | null
          recruiter_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "safety_driver_expiry_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      safety_incidents: {
        Row: {
          created_at: string
          created_by: string | null
          driver_name: string
          follow_up_due: string | null
          id: string
          incident_date: string
          incident_type: string
          recruiter_id: string
          status: string
          summary: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          driver_name: string
          follow_up_due?: string | null
          id?: string
          incident_date: string
          incident_type: string
          recruiter_id: string
          status?: string
          summary: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          driver_name?: string
          follow_up_due?: string | null
          id?: string
          incident_date?: string
          incident_type?: string
          recruiter_id?: string
          status?: string
          summary?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "safety_incidents_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_opportunities: {
        Row: {
          created_at: string
          id: string
          opportunity_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          opportunity_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          opportunity_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_opportunities_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_webhook_events: {
        Row: {
          attempt_count: number
          claim_token: string | null
          event_type: string
          id: string
          last_error_code: string | null
          last_failed_at: string | null
          lease_expires_at: string | null
          processed_at: string | null
          processing_started_at: string | null
          processing_status: string
          result_code: string | null
          stripe_event_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          claim_token?: string | null
          event_type: string
          id?: string
          last_error_code?: string | null
          last_failed_at?: string | null
          lease_expires_at?: string | null
          processed_at?: string | null
          processing_started_at?: string | null
          processing_status: string
          result_code?: string | null
          stripe_event_id: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          claim_token?: string | null
          event_type?: string
          id?: string
          last_error_code?: string | null
          last_failed_at?: string | null
          lease_expires_at?: string | null
          processed_at?: string | null
          processing_started_at?: string | null
          processing_status?: string
          result_code?: string | null
          stripe_event_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          id: string
          plan_key: string
          status: string
          stripe_customer_id: string | null
          stripe_price_id: string | null
          stripe_subscription_id: string | null
          trial_end: string | null
          trial_start: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          plan_key?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_price_id?: string | null
          stripe_subscription_id?: string | null
          trial_end?: string | null
          trial_start?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          plan_key?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_price_id?: string | null
          stripe_subscription_id?: string | null
          trial_end?: string | null
          trial_start?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      telegram_chat_bindings: {
        Row: {
          bound_at: string
          bound_by_user_id: string | null
          carrier_driver_relationship_id: string | null
          chat_type: string
          id: string
          recruiter_id: string
          revoked_at: string | null
          status: string
          telegram_chat_id: number
        }
        ComputedFields: never
        Insert: {
          bound_at?: string
          bound_by_user_id?: string | null
          carrier_driver_relationship_id?: string | null
          chat_type: string
          id?: string
          recruiter_id: string
          revoked_at?: string | null
          status?: string
          telegram_chat_id: number
        }
        Update: {
          bound_at?: string
          bound_by_user_id?: string | null
          carrier_driver_relationship_id?: string | null
          chat_type?: string
          id?: string
          recruiter_id?: string
          revoked_at?: string | null
          status?: string
          telegram_chat_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "telegram_chat_bindings_carrier_driver_relationship_id_fkey"
            columns: ["carrier_driver_relationship_id"]
            isOneToOne: false
            referencedRelation: "carrier_driver_relationships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_chat_bindings_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_conversation_alerts: {
        Row: {
          attempts: number
          claimed_at: string | null
          created_at: string
          id: string
          last_error_code: string | null
          notification_kind: string
          recipient_user_id: string
          recruiter_id: string
          sent_at: string | null
          status: string
          telegram_chat_id: number | null
          telegram_message_id: number | null
          thread_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          id?: string
          last_error_code?: string | null
          notification_kind: string
          recipient_user_id: string
          recruiter_id: string
          sent_at?: string | null
          status?: string
          telegram_chat_id?: number | null
          telegram_message_id?: number | null
          thread_id: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          id?: string
          last_error_code?: string | null
          notification_kind?: string
          recipient_user_id?: string
          recruiter_id?: string
          sent_at?: string | null
          status?: string
          telegram_chat_id?: number | null
          telegram_message_id?: number | null
          thread_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_conversation_alerts_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_conversation_alerts_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "conversation_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_conversation_message_deliveries: {
        Row: {
          attempts: number
          claimed_at: string | null
          conversation_message_id: string
          created_at: string
          id: string
          last_error_code: string | null
          recipient_user_id: string
          sent_at: string | null
          status: string
          telegram_chat_id: number | null
          telegram_message_id: number | null
          thread_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_at?: string | null
          conversation_message_id: string
          created_at?: string
          id?: string
          last_error_code?: string | null
          recipient_user_id: string
          sent_at?: string | null
          status?: string
          telegram_chat_id?: number | null
          telegram_message_id?: number | null
          thread_id: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          conversation_message_id?: string
          created_at?: string
          id?: string
          last_error_code?: string | null
          recipient_user_id?: string
          sent_at?: string | null
          status?: string
          telegram_chat_id?: number | null
          telegram_message_id?: number | null
          thread_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_conversation_message_deli_conversation_message_id_fkey"
            columns: ["conversation_message_id"]
            isOneToOne: false
            referencedRelation: "conversation_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_conversation_message_deliveries_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "conversation_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_dispatch_bind_tokens: {
        Row: {
          carrier_driver_relationship_id: string | null
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          invalidated_at: string | null
          issued_by_user_id: string
          recruiter_id: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          carrier_driver_relationship_id?: string | null
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          invalidated_at?: string | null
          issued_by_user_id: string
          recruiter_id: string
          token_hash: string
        }
        Update: {
          carrier_driver_relationship_id?: string | null
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          invalidated_at?: string | null
          issued_by_user_id?: string
          recruiter_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_dispatch_bind_tokens_carrier_driver_relationship__fkey"
            columns: ["carrier_driver_relationship_id"]
            isOneToOne: false
            referencedRelation: "carrier_driver_relationships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_dispatch_bind_tokens_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_dispatch_review_outbox: {
        Row: {
          attempt_count: number
          claim_token: string | null
          completed_at: string | null
          created_at: string
          delivery_state: string
          id: string
          last_failure_code: string | null
          lease_expires_at: string | null
          max_attempts: number
          next_attempt_at: string
          proposal_id: string
          telegram_message_id: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          claim_token?: string | null
          completed_at?: string | null
          created_at?: string
          delivery_state?: string
          id?: string
          last_failure_code?: string | null
          lease_expires_at?: string | null
          max_attempts?: number
          next_attempt_at?: string
          proposal_id: string
          telegram_message_id?: number | null
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          claim_token?: string | null
          completed_at?: string | null
          created_at?: string
          delivery_state?: string
          id?: string
          last_failure_code?: string | null
          lease_expires_at?: string | null
          max_attempts?: number
          next_attempt_at?: string
          proposal_id?: string
          telegram_message_id?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_dispatch_review_outbox_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: true
            referencedRelation: "telegram_dispatch_review_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_dispatch_review_proposals: {
        Row: {
          binding_id: string
          created_at: string
          decided_at: string | null
          decision_update_id: number | null
          expected_previous_status: string
          expires_at: string
          id: string
          load_id: string
          load_reference: string
          proposal_key: string
          proposed_status: string
          recruiter_id: string
          relationship_id: string
          reviewer_telegram_user_id: number | null
          reviewer_user_id: string | null
          source_payload_hash: string
          source_update_id: number
          status: string
          telegram_chat_id: number
        }
        ComputedFields: never
        Insert: {
          binding_id: string
          created_at?: string
          decided_at?: string | null
          decision_update_id?: number | null
          expected_previous_status: string
          expires_at?: string
          id?: string
          load_id: string
          load_reference: string
          proposal_key: string
          proposed_status: string
          recruiter_id: string
          relationship_id: string
          reviewer_telegram_user_id?: number | null
          reviewer_user_id?: string | null
          source_payload_hash: string
          source_update_id: number
          status?: string
          telegram_chat_id: number
        }
        Update: {
          binding_id?: string
          created_at?: string
          decided_at?: string | null
          decision_update_id?: number | null
          expected_previous_status?: string
          expires_at?: string
          id?: string
          load_id?: string
          load_reference?: string
          proposal_key?: string
          proposed_status?: string
          recruiter_id?: string
          relationship_id?: string
          reviewer_telegram_user_id?: number | null
          reviewer_user_id?: string | null
          source_payload_hash?: string
          source_update_id?: number
          status?: string
          telegram_chat_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "telegram_dispatch_review_proposals_binding_id_fkey"
            columns: ["binding_id"]
            isOneToOne: false
            referencedRelation: "telegram_chat_bindings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_dispatch_review_proposals_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_dispatch_review_proposals_relationship_id_fkey"
            columns: ["relationship_id"]
            isOneToOne: false
            referencedRelation: "carrier_driver_relationships"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_driver_conversation_deliveries: {
        Row: {
          attempts: number
          claimed_at: string | null
          conversation_message_id: string
          created_at: string
          id: string
          last_error_code: string | null
          next_attempt_at: string | null
          recipient_user_id: string
          sent_at: string | null
          status: string
          telegram_chat_id: number | null
          telegram_message_id: number | null
          thread_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_at?: string | null
          conversation_message_id: string
          created_at?: string
          id?: string
          last_error_code?: string | null
          next_attempt_at?: string | null
          recipient_user_id: string
          sent_at?: string | null
          status?: string
          telegram_chat_id?: number | null
          telegram_message_id?: number | null
          thread_id: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          conversation_message_id?: string
          created_at?: string
          id?: string
          last_error_code?: string | null
          next_attempt_at?: string | null
          recipient_user_id?: string
          sent_at?: string | null
          status?: string
          telegram_chat_id?: number | null
          telegram_message_id?: number | null
          thread_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_driver_conversation_deliv_conversation_message_id_fkey"
            columns: ["conversation_message_id"]
            isOneToOne: false
            referencedRelation: "conversation_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_driver_conversation_deliveries_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "conversation_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_drop_load_proposals: {
        Row: {
          binding_id: string
          carrier_driver_relationship_id: string
          created_at: string
          created_load_id: string | null
          decided_at: string | null
          decided_by_telegram_user_id: number | null
          decided_by_user_id: string | null
          decision_update_id: number | null
          expires_at: string
          explicit_command: boolean
          id: string
          load_reference: string | null
          parsed: NonNullable<Json>
          recruiter_id: string
          source_message_id: number | null
          source_payload_hash: string
          source_update_id: number
          status: string
          submitted_by_telegram_user_id: number
          telegram_chat_id: number
        }
        ComputedFields: never
        Insert: {
          binding_id: string
          carrier_driver_relationship_id: string
          created_at?: string
          created_load_id?: string | null
          decided_at?: string | null
          decided_by_telegram_user_id?: number | null
          decided_by_user_id?: string | null
          decision_update_id?: number | null
          expires_at?: string
          explicit_command?: boolean
          id?: string
          load_reference?: string | null
          parsed?: NonNullable<Json>
          recruiter_id: string
          source_message_id?: number | null
          source_payload_hash: string
          source_update_id: number
          status?: string
          submitted_by_telegram_user_id: number
          telegram_chat_id: number
        }
        Update: {
          binding_id?: string
          carrier_driver_relationship_id?: string
          created_at?: string
          created_load_id?: string | null
          decided_at?: string | null
          decided_by_telegram_user_id?: number | null
          decided_by_user_id?: string | null
          decision_update_id?: number | null
          expires_at?: string
          explicit_command?: boolean
          id?: string
          load_reference?: string | null
          parsed?: NonNullable<Json>
          recruiter_id?: string
          source_message_id?: number | null
          source_payload_hash?: string
          source_update_id?: number
          status?: string
          submitted_by_telegram_user_id?: number
          telegram_chat_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "telegram_drop_load_proposals_binding_id_fkey"
            columns: ["binding_id"]
            isOneToOne: false
            referencedRelation: "telegram_chat_bindings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_drop_load_proposals_carrier_driver_relationship_i_fkey"
            columns: ["carrier_driver_relationship_id"]
            isOneToOne: false
            referencedRelation: "carrier_driver_relationships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_drop_load_proposals_created_load_id_fkey"
            columns: ["created_load_id"]
            isOneToOne: false
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_drop_load_proposals_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_google_handoffs: {
        Row: {
          approved_at: string | null
          code_hash: string
          created_at: string
          email: string | null
          expires_at: string
          id: string
          intent: string
          purpose: string
          redeemed_at: string | null
          status: string
          telegram_user_id: number
          user_id: string | null
          view: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          code_hash: string
          created_at?: string
          email?: string | null
          expires_at: string
          id?: string
          intent?: string
          purpose?: string
          redeemed_at?: string | null
          status?: string
          telegram_user_id: number
          user_id?: string | null
          view?: string
        }
        Update: {
          approved_at?: string | null
          code_hash?: string
          created_at?: string
          email?: string | null
          expires_at?: string
          id?: string
          intent?: string
          purpose?: string
          redeemed_at?: string | null
          status?: string
          telegram_user_id?: number
          user_id?: string | null
          view?: string
        }
        Relationships: []
      }
      telegram_group_load_cards: {
        Row: {
          card_text_hash: string | null
          last_card_at: string | null
          last_card_message_id: number | null
          load_id: string
          pin_warning_at: string | null
          pinned_message_id: number | null
          telegram_chat_id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          card_text_hash?: string | null
          last_card_at?: string | null
          last_card_message_id?: number | null
          load_id: string
          pin_warning_at?: string | null
          pinned_message_id?: number | null
          telegram_chat_id: number
          updated_at?: string
        }
        Update: {
          card_text_hash?: string | null
          last_card_at?: string | null
          last_card_message_id?: number | null
          load_id?: string
          pin_warning_at?: string | null
          pinned_message_id?: number | null
          telegram_chat_id?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_group_load_cards_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_link_tokens: {
        Row: {
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          invalidated_at: string | null
          token_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          invalidated_at?: string | null
          token_hash: string
          user_id: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          invalidated_at?: string | null
          token_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      telegram_load_alerts: {
        Row: {
          attempts: number
          carrier_driver_relationship_id: string | null
          chat_kind: string
          claimed_at: string | null
          created_at: string
          dropoff_location: string
          event_type: string
          id: string
          last_error_code: string | null
          load_id: string
          load_reference: string | null
          load_status: string
          next_attempt_at: string | null
          pickup_date: string
          pickup_location: string
          sent_at: string | null
          status: string
          telegram_chat_id: number
          telegram_message_id: number | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          carrier_driver_relationship_id?: string | null
          chat_kind: string
          claimed_at?: string | null
          created_at?: string
          dropoff_location?: string
          event_type: string
          id?: string
          last_error_code?: string | null
          load_id: string
          load_reference?: string | null
          load_status?: string
          next_attempt_at?: string | null
          pickup_date?: string
          pickup_location?: string
          sent_at?: string | null
          status?: string
          telegram_chat_id: number
          telegram_message_id?: number | null
        }
        Update: {
          attempts?: number
          carrier_driver_relationship_id?: string | null
          chat_kind?: string
          claimed_at?: string | null
          created_at?: string
          dropoff_location?: string
          event_type?: string
          id?: string
          last_error_code?: string | null
          load_id?: string
          load_reference?: string | null
          load_status?: string
          next_attempt_at?: string | null
          pickup_date?: string
          pickup_location?: string
          sent_at?: string | null
          status?: string
          telegram_chat_id?: number
          telegram_message_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "telegram_load_alerts_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_load_documents: {
        Row: {
          caption: string | null
          created_at: string
          decided_at: string | null
          file_unique_id: string | null
          id: string
          kind: string
          load_id: string
          status: string
          telegram_chat_id: number
          telegram_file_id: string
          telegram_message_id: number | null
          uploaded_by_telegram_user_id: number | null
          uploaded_by_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          decided_at?: string | null
          file_unique_id?: string | null
          id?: string
          kind: string
          load_id: string
          status?: string
          telegram_chat_id: number
          telegram_file_id: string
          telegram_message_id?: number | null
          uploaded_by_telegram_user_id?: number | null
          uploaded_by_user_id?: string | null
        }
        Update: {
          caption?: string | null
          created_at?: string
          decided_at?: string | null
          file_unique_id?: string | null
          id?: string
          kind?: string
          load_id?: string
          status?: string
          telegram_chat_id?: number
          telegram_file_id?: string
          telegram_message_id?: number | null
          uploaded_by_telegram_user_id?: number | null
          uploaded_by_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "telegram_load_documents_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_load_reminders: {
        Row: {
          attempts: number
          claimed_at: string | null
          created_at: string
          due_at: string
          escalated_at: string | null
          id: string
          kind: string
          last_error_code: string | null
          load_id: string
          next_attempt_at: string | null
          pass: number
          sent_at: string | null
          status: string
          telegram_chat_id: number
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          due_at?: string
          escalated_at?: string | null
          id?: string
          kind: string
          last_error_code?: string | null
          load_id: string
          next_attempt_at?: string | null
          pass?: number
          sent_at?: string | null
          status?: string
          telegram_chat_id: number
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          due_at?: string
          escalated_at?: string | null
          id?: string
          kind?: string
          last_error_code?: string | null
          load_id?: string
          next_attempt_at?: string | null
          pass?: number
          sent_at?: string | null
          status?: string
          telegram_chat_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "telegram_load_reminders_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: false
            referencedRelation: "loads"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_opportunity_drafts: {
        Row: {
          actor_user_id: string
          created_at: string
          created_opportunity_id: string | null
          expires_at: string
          extracted_payload: Json | null
          id: string
          last_error_code: string | null
          pending_field: string | null
          raw_source_text: string | null
          recruiter_id: string
          source_file_id: string | null
          source_update_id: number | null
          state: string
          telegram_chat_id: number
          telegram_user_id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          created_at?: string
          created_opportunity_id?: string | null
          expires_at?: string
          extracted_payload?: Json | null
          id?: string
          last_error_code?: string | null
          pending_field?: string | null
          raw_source_text?: string | null
          recruiter_id: string
          source_file_id?: string | null
          source_update_id?: number | null
          state?: string
          telegram_chat_id: number
          telegram_user_id: number
          updated_at?: string
        }
        Update: {
          actor_user_id?: string
          created_at?: string
          created_opportunity_id?: string | null
          expires_at?: string
          extracted_payload?: Json | null
          id?: string
          last_error_code?: string | null
          pending_field?: string | null
          raw_source_text?: string | null
          recruiter_id?: string
          source_file_id?: string | null
          source_update_id?: number | null
          state?: string
          telegram_chat_id?: number
          telegram_user_id?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_opportunity_drafts_created_opportunity_id_fkey"
            columns: ["created_opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_opportunity_drafts_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_pending_actions: {
        Row: {
          actor_user_id: string
          application_id: string | null
          created_at: string
          expires_at: string
          id: string
          kind: string
          payload: NonNullable<Json>
          recruiter_id: string
          state: string
          telegram_chat_id: number
          telegram_user_id: number
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          application_id?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          kind: string
          payload?: NonNullable<Json>
          recruiter_id: string
          state?: string
          telegram_chat_id: number
          telegram_user_id: number
        }
        Update: {
          actor_user_id?: string
          application_id?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          kind?: string
          payload?: NonNullable<Json>
          recruiter_id?: string
          state?: string
          telegram_chat_id?: number
          telegram_user_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "telegram_pending_actions_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "opportunity_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_pending_actions_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiter_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_poll_state: {
        Row: {
          id: number
          last_confirmed_update_id: number
          lease_expires_at: string | null
          lease_token: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          last_confirmed_update_id?: number
          lease_expires_at?: string | null
          lease_token?: string | null
          updated_at?: string
        }
        Update: {
          id?: number
          last_confirmed_update_id?: number
          lease_expires_at?: string | null
          lease_token?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      telegram_update_receipts: {
        Row: {
          payload_hash: string
          processed_at: string
          result_code: string
          status: string
          telegram_chat_id: number | null
          telegram_user_id: number | null
          update_id: number
          update_type: string
        }
        ComputedFields: never
        Insert: {
          payload_hash: string
          processed_at?: string
          result_code: string
          status: string
          telegram_chat_id?: number | null
          telegram_user_id?: number | null
          update_id: number
          update_type: string
        }
        Update: {
          payload_hash?: string
          processed_at?: string
          result_code?: string
          status?: string
          telegram_chat_id?: number | null
          telegram_user_id?: number | null
          update_id?: number
          update_type?: string
        }
        Relationships: []
      }
      telegram_user_links: {
        Row: {
          id: string
          linked_at: string
          revoked_at: string | null
          status: string
          telegram_user_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          linked_at?: string
          revoked_at?: string | null
          status?: string
          telegram_user_id: number
          user_id: string
        }
        Update: {
          id?: string
          linked_at?: string
          revoked_at?: string | null
          status?: string
          telegram_user_id?: number
          user_id?: string
        }
        Relationships: []
      }
      user_alerts: {
        Row: {
          created_at: string
          dedupe_key: string
          dismissed_at: string | null
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dedupe_key: string
          dismissed_at?: string | null
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          dedupe_key?: string
          dismissed_at?: string | null
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      user_capabilities: {
        Row: {
          activated_at: string | null
          capability: Database["public"]["Enums"]["user_capability_type"]
          created_at: string
          status: Database["public"]["Enums"]["user_capability_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          capability: Database["public"]["Enums"]["user_capability_type"]
          created_at?: string
          status: Database["public"]["Enums"]["user_capability_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          activated_at?: string | null
          capability?: Database["public"]["Enums"]["user_capability_type"]
          created_at?: string
          status?: Database["public"]["Enums"]["user_capability_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_settings: {
        Row: {
          buffer_percent: number | null
          company_name: string | null
          company_start_date: string | null
          created_at: string
          currency: string
          default_dh_pay_rate: number | null
          default_dh_pay_status: string
          default_other_fees: number | null
          default_pay_model: string | null
          default_rate_per_mile: number | null
          federal_tax_percent: number | null
          home_time_ended_at: string | null
          home_time_mode: boolean
          home_time_paused_template_ids: string[]
          home_time_started_at: string | null
          id: string
          include_se_tax: boolean | null
          lifecycle_emails_opt_in: boolean
          onboarding_completed: boolean
          pay_percentage: number | null
          pay_type: string
          se_tax_percent: number | null
          state_tax_percent: number | null
          target_deadhead_pct: number | null
          target_margin_pct: number | null
          target_rpm: number | null
          tax_base_type: string | null
          tax_estimator_enabled: boolean
          tax_reminder_offsets: number[] | null
          tax_reminders_enabled: boolean
          updated_at: string
          user_id: string
          week_start_day: string
        }
        ComputedFields: never
        Insert: {
          buffer_percent?: number | null
          company_name?: string | null
          company_start_date?: string | null
          created_at?: string
          currency?: string
          default_dh_pay_rate?: number | null
          default_dh_pay_status?: string
          default_other_fees?: number | null
          default_pay_model?: string | null
          default_rate_per_mile?: number | null
          federal_tax_percent?: number | null
          home_time_ended_at?: string | null
          home_time_mode?: boolean
          home_time_paused_template_ids?: string[]
          home_time_started_at?: string | null
          id?: string
          include_se_tax?: boolean | null
          lifecycle_emails_opt_in?: boolean
          onboarding_completed?: boolean
          pay_percentage?: number | null
          pay_type?: string
          se_tax_percent?: number | null
          state_tax_percent?: number | null
          target_deadhead_pct?: number | null
          target_margin_pct?: number | null
          target_rpm?: number | null
          tax_base_type?: string | null
          tax_estimator_enabled?: boolean
          tax_reminder_offsets?: number[] | null
          tax_reminders_enabled?: boolean
          updated_at?: string
          user_id: string
          week_start_day?: string
        }
        Update: {
          buffer_percent?: number | null
          company_name?: string | null
          company_start_date?: string | null
          created_at?: string
          currency?: string
          default_dh_pay_rate?: number | null
          default_dh_pay_status?: string
          default_other_fees?: number | null
          default_pay_model?: string | null
          default_rate_per_mile?: number | null
          federal_tax_percent?: number | null
          home_time_ended_at?: string | null
          home_time_mode?: boolean
          home_time_paused_template_ids?: string[]
          home_time_started_at?: string | null
          id?: string
          include_se_tax?: boolean | null
          lifecycle_emails_opt_in?: boolean
          onboarding_completed?: boolean
          pay_percentage?: number | null
          pay_type?: string
          se_tax_percent?: number | null
          state_tax_percent?: number | null
          target_deadhead_pct?: number | null
          target_margin_pct?: number | null
          target_rpm?: number | null
          tax_base_type?: string | null
          tax_estimator_enabled?: boolean
          tax_reminder_offsets?: number[] | null
          tax_reminders_enabled?: boolean
          updated_at?: string
          user_id?: string
          week_start_day?: string
        }
        Relationships: []
      }
      weekly_snapshots: {
        Row: {
          created_at: string
          deadhead_percentage: number
          finalized_at: string
          id: string
          known_difference: number
          total_actual_pay: number
          total_deadhead_miles: number
          total_estimated_pay: number
          total_loaded_miles: number
          total_loads: number
          unpaid_count: number
          unpaid_estimated: number
          user_id: string
          week_end: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deadhead_percentage?: number
          finalized_at?: string
          id?: string
          known_difference?: number
          total_actual_pay?: number
          total_deadhead_miles?: number
          total_estimated_pay?: number
          total_loaded_miles?: number
          total_loads?: number
          unpaid_count?: number
          unpaid_estimated?: number
          user_id: string
          week_end: string
          week_start: string
        }
        Update: {
          created_at?: string
          deadhead_percentage?: number
          finalized_at?: string
          id?: string
          known_difference?: number
          total_actual_pay?: number
          total_deadhead_miles?: number
          total_estimated_pay?: number
          total_loaded_miles?: number
          total_loads?: number
          unpaid_count?: number
          unpaid_estimated?: number
          user_id?: string
          week_end?: string
          week_start?: string
        }
        Relationships: []
      }
    }
    Views: {
      parking_reports_public: {
        Row: {
          created_at: string | null
          id: string | null
          notes: string | null
          parking_id: string | null
          report_hour_bucket: string | null
          safety_rating: number | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string | null
          notes?: string | null
          parking_id?: string | null
          report_hour_bucket?: string | null
          safety_rating?: number | null
          status?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string | null
          notes?: string | null
          parking_id?: string | null
          report_hour_bucket?: string | null
          safety_rating?: number | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parking_reports_parking_id_fkey"
            columns: ["parking_id"]
            isOneToOne: false
            referencedRelation: "parking_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      parking_verifications_public: {
        Row: {
          created_at: string | null
          id: string | null
          parking_id: string | null
          verification_hour_bucket: string | null
          verified_status: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string | null
          parking_id?: string | null
          verification_hour_bucket?: string | null
          verified_status?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string | null
          parking_id?: string | null
          verification_hour_bucket?: string | null
          verified_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parking_verifications_parking_id_fkey"
            columns: ["parking_id"]
            isOneToOne: false
            referencedRelation: "parking_locations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _agency_delegation_operationally_active: {
        Args: {
          _delegation_id: string
          _driver_user_id: string
          _member_user_id: string
        }
        Returns: boolean
      }
      _agency_member_paid_operational_authority: {
        Args: { _agency_id: string; _uid: string }
        Returns: boolean
      }
      _agency_plan_defaults: {
        Args: { _plan_key: string }
        Returns: {
          active_client_limit: number
          member_limit: number
          service_package_limit: number
        }[]
      }
      _agency_plan_label: { Args: { _plan_key: string }; Returns: string }
      _assistant_context_permissions: {
        Args: { _scope: string; _target: string }
        Returns: string[]
      }
      _assistant_permissions_valid: {
        Args: { _permissions: string[]; _scope: string }
        Returns: boolean
      }
      _assistant_session_valid: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      _assistant_source_allowed: {
        Args: { _key: string; _perms: string[]; _scope: string }
        Returns: boolean
      }
      _build_recruiter_staff_report_payload: {
        Args: { _from: string; _recruiter_id: string; _to: string }
        Returns: Json
      }
      _derive_recruiter_capability_status: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["user_capability_status"]
      }
      _opportunity_jsonb_number: { Args: { j: Json }; Returns: number }
      _opportunity_numeric_is_finite: { Args: { v: number }; Returns: boolean }
      _owner_qa_fixture_related_users: {
        Args: {
          _qa_agency_profile_id: string
          _qa_owner_user_id: string
          _qa_recruiter_profile_id: string
          _qa_user_id: string
        }
        Returns: string[]
      }
      _owner_qa_fixture_reset_counts: {
        Args: {
          _qa_agency_profile_id: string
          _qa_owner_user_id: string
          _qa_recruiter_profile_id: string
          _qa_user_id: string
        }
        Returns: Json
      }
      _owner_qa_fixture_reset_guard: {
        Args: {
          _qa_agency_profile_id: string
          _qa_recruiter_profile_id: string
          _qa_user_id: string
        }
        Returns: undefined
      }
      _owner_qa_fixture_roots: {
        Args: Record<PropertyKey, never>
        Returns: Record<string, unknown>
      }
      _owner_qa_persona_for: {
        Args: { _user_id: string }
        Returns: {
          domain: string
          expires_at: string
          persona: string
        }[]
      }
      _owner_qa_rw2_ensure_aux_user: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      _owner_qa_rw2_perm_map: {
        Args: { _enum: string; _true_keys: string[] }
        Returns: Json
      }
      _professional_profile_normalize_string_array: {
        Args: {
          _input: string[]
          _label: string
          _max_elems: number
          _max_len: number
        }
        Returns: string[]
      }
      _professional_profile_relationship_authorized: {
        Args: { _target: string; _viewer: string }
        Returns: boolean
      }
      _professional_profile_string_array_is_canonical: {
        Args: { _input: string[]; _max_elems: number; _max_len: number }
        Returns: boolean
      }
      _qa_opportunity_test_access_allowed: {
        Args: { _opportunity_id: string }
        Returns: boolean
      }
      _recruiter_driver_card: {
        Args: { _application_id: string; _recruiter_id: string }
        Returns: Json
      }
      _sync_recruiter_capability: {
        Args: { _user_id: string }
        Returns: undefined
      }
      _telegram_essential_answer_patch: {
        Args: { _answer: string; _field: string }
        Returns: Json
      }
      _telegram_genqa_dispatch_active: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      _telegram_genqa_dispatch_actor: {
        Args: { _actor: number }
        Returns: undefined
      }
      _telegram_genqa_dispatch_assert: {
        Args: { _chat?: number; _type?: string }
        Returns: undefined
      }
      _telegram_genqa_dispatch_outbox: {
        Args: { _id: string }
        Returns: undefined
      }
      _telegram_genqa_dispatch_proposal: {
        Args: { _id: string }
        Returns: boolean
      }
      _telegram_genqa_dispatch_scope: {
        Args: Record<PropertyKey, never>
        Returns: {
          binding_id: string
          chat_id: number
          chat_type: string
          recruiter_id: string
          relationship_id: string
        }[]
      }
      _telegram_qa_dispatch_active: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      _telegram_qa_dispatch_actor: {
        Args: { _actor: number }
        Returns: undefined
      }
      _telegram_qa_dispatch_assert: {
        Args: { _chat?: number; _type?: string }
        Returns: undefined
      }
      _telegram_qa_dispatch_proposal: {
        Args: { _id: string }
        Returns: boolean
      }
      _telegram_qa_dispatch_scope: {
        Args: Record<PropertyKey, never>
        Returns: {
          binding_id: string
          chat_id: number
          chat_type: string
          recruiter_id: string
          relationship_id: string
        }[]
      }
      _telegram_quick_post_editable_keys: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      _telegram_quick_post_filter_payload: {
        Args: { _payload: Json }
        Returns: Json
      }
      _telegram_quick_post_recruiter: {
        Args: { _telegram_user_id: number }
        Returns: string
      }
      accept_agency_invite: {
        Args: { _token: string }
        Returns: {
          accepted_at: string | null
          agency_id: string
          created_at: string
          id: string
          invite_email: string
          invite_expires_at: string | null
          invite_token_hash: string | null
          invited_at: string
          member_user_id: string | null
          revoked_at: string | null
          role: Database["public"]["Enums"]["agency_member_role"]
          status: Database["public"]["Enums"]["agency_member_status"]
          updated_at: string
          workspace_permissions: NonNullable<Json>
        }
        SetofOptions: {
          from: "*"
          to: "agency_members"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      accept_assistant_invite: { Args: { _token: string }; Returns: Json }
      accept_conversation_thread: {
        Args: { _thread_id: string }
        Returns: string
      }
      accept_my_pending_assistant_invite: {
        Args: { _id: string }
        Returns: Json
      }
      accept_my_pending_recruiter_invite: {
        Args: { _id: string }
        Returns: Json
      }
      accept_recruiter_member_invite: {
        Args: { _token: string }
        Returns: Json
      }
      accept_recruiter_posting_terms: {
        Args: { _version: string }
        Returns: string
      }
      activate_my_driver_workspace: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["user_capability_status"]
      }
      admin_can: { Args: { _cap: string }; Returns: boolean }
      admin_has_scope: { Args: { _scope: string }; Returns: boolean }
      admin_list_driver_report_disputes: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_list_reported_recruiter_reviews: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_moderate_driver_report_dispute: {
        Args: { _note?: string; _outcome: string; _rating_id: string }
        Returns: Json
      }
      admin_moderate_recruiter_review: {
        Args: {
          _action: string
          _note?: string
          _reason_category?: string
          _review_id: string
        }
        Returns: string
      }
      admin_set_dot_mc_verification: {
        Args: { _note?: string; _recruiter_id: string; _status: string }
        Returns: Json
      }
      agency_capacity: { Args: { _agency_id: string }; Returns: Json }
      agency_lifecycle_action: {
        Args: {
          _action: string
          _agency_id: string
          _new_owner_user_id?: string
        }
        Returns: Json
      }
      agency_onboarding_state: { Args: { _agency_id: string }; Returns: Json }
      agency_team_occupied_seats: {
        Args: { _agency_id: string }
        Returns: number
      }
      agency_team_workspace_within_limit: {
        Args: { _agency_id: string }
        Returns: boolean
      }
      ai_finalize_usage: {
        Args: { _status: string; _usage_id: string }
        Returns: boolean
      }
      ai_reserve_usage: {
        Args: {
          _daily_cap: number
          _feature: string
          _idempotency_key?: string
          _input_chars: number
          _model: string
          _user_id: string
          _workspace_id: string
        }
        Returns: Json
      }
      apply_recruiter_intent: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      assert_agency_limit: {
        Args: { _action: string; _agency_id: string }
        Returns: undefined
      }
      assistant_activity_digest: {
        Args: { _days?: number }
        Returns: {
          action: string
          count: number
        }[]
      }
      assistant_add_user_message: {
        Args: { _content: string; _request_id: string; _thread_id: string }
        Returns: string
      }
      assistant_clear_my_history: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      assistant_create_thread: {
        Args: {
          _required_permissions: string[]
          _scope_kind: string
          _target_id: string
        }
        Returns: {
          expires_at: string
          thread_id: string
        }[]
      }
      assistant_delete_load_stops: {
        Args: { _driver: string; _load_id: string }
        Returns: number
      }
      assistant_delete_thread: {
        Args: { _thread_id: string }
        Returns: boolean
      }
      assistant_driver_capacity: { Args: { _uid: string }; Returns: number }
      assistant_finalize_turn: {
        Args: {
          _content: string
          _lease_id: string
          _reservation_id: string
          _sources: string[]
          _success: boolean
        }
        Returns: {
          reply_message_id: string
          status: string
        }[]
      }
      assistant_get_reply: {
        Args: { _message_id: string; _thread_id: string }
        Returns: {
          content: string
          created_at: string
          id: string
          role: string
          sources: string[]
        }[]
      }
      assistant_has_permission: {
        Args: { _assistant: string; _driver: string; _perm: string }
        Returns: boolean
      }
      assistant_list_contexts: {
        Args: { _limit?: number; _offset?: number }
        Returns: {
          has_more: boolean
          label: string
          permissions: string[]
          scope_kind: string
          target_id: string
        }[]
      }
      assistant_list_messages: {
        Args: {
          _before?: string
          _before_id?: string
          _limit?: number
          _thread_id: string
        }
        Returns: {
          content: string
          created_at: string
          id: string
          role: string
          sources: string[]
        }[]
      }
      assistant_list_threads: {
        Args: { _before?: string; _before_id?: string; _limit?: number }
        Returns: {
          created_at: string
          expires_at: string
          id: string
          preview: string
          scope_kind: string
          scope_target_id: string
        }[]
      }
      assistant_purge_expired: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      assistant_reserve_turn: {
        Args: {
          _content: string
          _request_id: string
          _scope_kind: string
          _target_id: string
          _thread_id: string
        }
        Returns: {
          lease_id: string
          reply_message_id: string
          reservation_id: string
          status: string
          thread_id: string
          user_message_id: string
        }[]
      }
      assistant_scope_authorized: {
        Args: { _permissions: string[]; _scope: string; _target: string }
        Returns: boolean
      }
      assistant_start_thread: {
        Args: { _scope_kind: string; _target_id: string }
        Returns: {
          expires_at: string
          thread_id: string
        }[]
      }
      assistant_thread_context: { Args: { _thread_id: string }; Returns: Json }
      assistant_thread_live: { Args: { _thread_id: string }; Returns: boolean }
      assistant_work_queue_counts: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      attach_load_ratecon: {
        Args: {
          _confirmed?: boolean
          _extracted?: Json
          _file_name: string
          _load_id: string
          _mime_type?: string
          _recruiter_id: string
          _size_bytes?: number
          _storage_path: string
        }
        Returns: Json
      }
      award_load_points: {
        Args: { _load_id: string }
        Returns: {
          best_weekly_period_start: string | null
          best_weekly_points: number
          last_activity_date: string | null
          load_points: number
          parking_points: number
          streak_days: number
          total_points: number
          updated_at: string
          user_id: string
          weekly_period_start: string | null
          weekly_points: number
        }
        SetofOptions: {
          from: "*"
          to: "driver_points"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      award_parking_report_points: {
        Args: { _report_id: string }
        Returns: {
          best_weekly_period_start: string | null
          best_weekly_points: number
          last_activity_date: string | null
          load_points: number
          parking_points: number
          streak_days: number
          total_points: number
          updated_at: string
          user_id: string
          weekly_period_start: string | null
          weekly_points: number
        }
        SetofOptions: {
          from: "*"
          to: "driver_points"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      award_parking_verification_points: {
        Args: { _verification_id: string }
        Returns: {
          best_weekly_period_start: string | null
          best_weekly_points: number
          last_activity_date: string | null
          load_points: number
          parking_points: number
          streak_days: number
          total_points: number
          updated_at: string
          user_id: string
          weekly_period_start: string | null
          weekly_points: number
        }
        SetofOptions: {
          from: "*"
          to: "driver_points"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      award_points: {
        Args: { _amount: number; _category: string; _user_id: string }
        Returns: {
          best_weekly_period_start: string | null
          best_weekly_points: number
          last_activity_date: string | null
          load_points: number
          parking_points: number
          streak_days: number
          total_points: number
          updated_at: string
          user_id: string
          weekly_period_start: string | null
          weekly_points: number
        }
        SetofOptions: {
          from: "*"
          to: "driver_points"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      b2_notify: {
        Args: {
          _body: string
          _dedupe: string
          _payload: Json
          _title: string
          _type: string
          _user: string
        }
        Returns: boolean
      }
      b2_saved_opportunity_expiry_alerts: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      begin_recruiter_setup: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["user_capability_status"]
      }
      bind_recruiter_checkout_customer: {
        Args: { _claim_token: string; _customer_id: string; _intent_id: string }
        Returns: {
          outcome: string
          reason: string
        }[]
      }
      build_application_submission_snapshot: {
        Args: {
          _attestations?: Json
          _driver_user_id: string
          _opportunity_id: string
        }
        Returns: Json
      }
      build_lane_key: {
        Args: { _dropoff: string; _pickup: string }
        Returns: string
      }
      c_applicant_status_history: {
        Args: { _application_id: string }
        Returns: {
          changed_at: string
          status: string
        }[]
      }
      c_pause_excess_opportunities: {
        Args: { _recruiter_id: string }
        Returns: number
      }
      c_referral_bonus_due_sweep: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      can_access_fleet: {
        Args: { _recruiter_id: string; _write?: boolean }
        Returns: boolean
      }
      can_access_safety_records: {
        Args: { _recruiter_id: string; _write?: boolean }
        Returns: boolean
      }
      can_read_load_ratecon_object: {
        Args: { _storage_path: string }
        Returns: boolean
      }
      canonical_load_operating_miles: {
        Args: { _deadhead: number; _loaded: number; _stored_total: number }
        Returns: number
      }
      capture_load_accessorial: {
        Args: {
          _amount?: number
          _kind: string
          _load_id: string
          _minutes?: number
          _note?: string
          _recruiter_id: string
        }
        Returns: Json
      }
      claim_business_checkout: {
        Args: {
          _context: string
          _plan_key: string
          _request_key: string
          _subject_id: string
          _user_id: string
        }
        Returns: {
          checkout_expires_at: string
          claim_context: string
          claim_plan_key: string
          claim_state: string
          claim_subject_id: string
          claim_token: string
          generation: number
          lease_expires_at: string
          outcome: string
          reason: string
          stripe_checkout_session_id: string
        }[]
      }
      claim_feedback_alert: {
        Args: { _cap_per_hour?: number; _feedback_id: string }
        Returns: string
      }
      claim_my_driver_pro_grant: {
        Args: Record<PropertyKey, never>
        Returns: {
          campaign: string
          claim_deadline: string
          claimed_at: string | null
          created_at: string
          ends_at: string | null
          starts_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "driver_pro_grants"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_paste_parse: { Args: Record<PropertyKey, never>; Returns: Json }
      claim_recruiter_checkout_intent: {
        Args: { _plan: string; _recruiter_id: string; _user_id: string }
        Returns: {
          checkout_expires_at: string
          checkout_url: string
          claim_token: string
          generation: number
          intent_id: string
          outcome: string
          reason: string
          stripe_checkout_session_id: string
          stripe_customer_id: string
        }[]
      }
      claim_stripe_webhook_event: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_lease_seconds: number
        }
        Returns: {
          attempt: number
          claim_token: string
          result: string
        }[]
      }
      clean_assistant_permissions: { Args: { _p: Json }; Returns: Json }
      close_conversation_thread: {
        Args: { _thread_id: string }
        Returns: string
      }
      company_driver_connections: {
        Args: { _recruiter_id?: string }
        Returns: Json
      }
      company_driver_invite: {
        Args: { _email: string; _recruiter_id: string }
        Returns: Json
      }
      company_driver_owner_eligible: {
        Args: { _recruiter_id: string }
        Returns: boolean
      }
      company_driver_respond: {
        Args: { _accept: boolean; _invite_id: string }
        Returns: Json
      }
      company_driver_revoke: {
        Args: { _invite_id: string; _recruiter_id: string }
        Returns: undefined
      }
      complete_approved_contract_hire: {
        Args: { _application_id: string }
        Returns: string
      }
      complete_business_checkout_claim: {
        Args: {
          _checkout_expires_at: string
          _claim_token: string
          _context: string
          _session_id: string
          _user_id: string
        }
        Returns: {
          outcome: string
          reason: string
        }[]
      }
      complete_recruiter_checkout_intent: {
        Args: {
          _checkout_expires_at: string
          _checkout_url: string
          _claim_token: string
          _customer_id: string
          _intent_id: string
          _session_id: string
        }
        Returns: {
          outcome: string
          reason: string
        }[]
      }
      complete_stripe_webhook_event: {
        Args: {
          p_claim_token: string
          p_event_id: string
          p_result_code: string
        }
        Returns: boolean
      }
      confirm_referral_receipt: {
        Args: { _received: boolean; _referral_id: string }
        Returns: string
      }
      consume_telegram_dispatch_bind_token: {
        Args: {
          _chat_type: string
          _raw_token: string
          _telegram_chat_id: number
          _telegram_user_id: number
        }
        Returns: {
          bound_at: string
          bound_by_user_id: string | null
          carrier_driver_relationship_id: string | null
          chat_type: string
          id: string
          recruiter_id: string
          revoked_at: string | null
          status: string
          telegram_chat_id: number
        }
        SetofOptions: {
          from: "*"
          to: "telegram_chat_bindings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      consume_telegram_link_token: {
        Args: { _raw_token: string; _telegram_user_id: number }
        Returns: {
          id: string
          linked_at: string
          revoked_at: string | null
          status: string
          telegram_user_id: number
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "telegram_user_links"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      contract_ask_question: {
        Args: {
          _application_id: string
          _body: string
          _clause_id: string
          _client_message_id: string
          _quick_action?: string
          _version_id: string
        }
        Returns: Json
      }
      conversation_block_thread: {
        Args: { _thread_id: string }
        Returns: boolean
      }
      conversation_mark_read: { Args: { _thread_id: string }; Returns: string }
      conversation_post_message: {
        Args: { _body: string; _client_message_id: string; _thread_id: string }
        Returns: string
      }
      conversation_report_thread: {
        Args: { _details?: string; _reason: string; _thread_id: string }
        Returns: string
      }
      conversation_unread_counts: {
        Args: { _workspace: string }
        Returns: {
          thread_id: string
          unread_count: number
        }[]
      }
      create_agency: {
        Args: { _contact_email?: string; _description?: string; _name: string }
        Returns: {
          contact_email: string | null
          created_at: string
          description: string | null
          id: string
          lifecycle_changed_at: string | null
          lifecycle_status: string
          name: string
          owner_user_id: string
          slug: string | null
          status: Database["public"]["Enums"]["agency_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "agency_profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_agency_delegation_request: {
        Args: {
          _client_request_id: string
          _member_user_id: string
          _requested_permissions: Json
        }
        Returns: {
          agency_id: string
          client_request_id: string | null
          created_at: string
          created_by_user_id: string
          decided_at: string | null
          driver_user_id: string
          id: string
          member_invite_email: string
          member_user_id: string
          requested_permissions: NonNullable<Json>
          status: Database["public"]["Enums"]["agency_delegation_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "agency_delegation_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_agency_package: {
        Args: {
          _agency_id: string
          _billing_frequency_display_text: string
          _description: string
          _included_services: Json
          _name: string
          _price_display_text: string
          _recommended_permissions: Json
          _sort_order?: number
        }
        Returns: {
          agency_id: string
          billing_frequency_display_text: string | null
          created_at: string
          description: string | null
          id: string
          included_services: NonNullable<Json>
          is_active: boolean
          name: string
          price_display_text: string | null
          recommended_permissions: NonNullable<Json>
          sort_order: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "agency_service_packages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_agency_work_item: {
        Args: {
          _agency_id: string
          _assigned_member_user_id: string
          _client_request_id: string
          _description: string
          _driver_user_id: string
          _due_date: string
          _priority: Database["public"]["Enums"]["agency_work_item_priority"]
          _title: string
          _type: Database["public"]["Enums"]["agency_work_item_type"]
        }
        Returns: {
          agency_id: string
          assigned_member_user_id: string | null
          client_request_id: string | null
          completed_at: string | null
          created_at: string
          created_by_user_id: string
          description: string | null
          driver_user_id: string
          due_date: string | null
          id: string
          last_driver_response: string | null
          last_driver_response_at: string | null
          priority: Database["public"]["Enums"]["agency_work_item_priority"]
          status: Database["public"]["Enums"]["agency_work_item_status"]
          title: string
          type: Database["public"]["Enums"]["agency_work_item_type"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "agency_work_items"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_driver_bonus_criteria: {
        Args: {
          _amount: number
          _category: string
          _driver_user_id: string
          _period_end: string
          _period_start: string
          _plain_terms: string
          _recruiter_id: string
          _threshold_score: number
        }
        Returns: Json
      }
      create_driver_referral_safe: {
        Args: {
          _consent_confirmed?: boolean
          _opportunity_id: string
          _recruiter_id: string
          _referred_driver_email?: string
          _referred_driver_name?: string
          _referred_driver_note?: string
          _referred_driver_phone?: string
        }
        Returns: string
      }
      create_notification: {
        Args: {
          _body: string
          _payload?: Json
          _title: string
          _type: string
          _user_id: string
        }
        Returns: string
      }
      create_platform_referral: {
        Args: { _email: string; _plan_family: string }
        Returns: string
      }
      create_recruiter_opportunity: {
        Args: { _payload: Json; _recruiter_id: string }
        Returns: Json
      }
      create_recruiter_opportunity_as_actor: {
        Args: { _actor_user_id: string; _payload: Json; _recruiter_id: string }
        Returns: Json
      }
      current_owner_qa_persona: {
        Args: Record<PropertyKey, never>
        Returns: {
          domain: string
          expires_at: string
          persona: string
        }[]
      }
      current_user_can_conversation_action: {
        Args: { _action: string; _thread_id: string }
        Returns: boolean
      }
      current_user_can_dispatch_load_action: {
        Args: {
          _driver_user_id: string
          _permission: Database["public"]["Enums"]["recruiter_workspace_permission"]
          _recruiter_id: string
          _relationship_id: string
        }
        Returns: boolean
      }
      current_user_can_export_recruiter_reports: {
        Args: { _recruiter_id: string }
        Returns: boolean
      }
      current_user_can_manage_recruiter_opportunities: {
        Args: { _recruiter_id: string }
        Returns: boolean
      }
      current_user_can_recruiter_application_action: {
        Args: {
          _permission: Database["public"]["Enums"]["recruiter_workspace_permission"]
          _recruiter_id: string
        }
        Returns: boolean
      }
      current_user_can_recruiter_contract_action: {
        Args: {
          _permission: Database["public"]["Enums"]["recruiter_workspace_permission"]
          _recruiter_id: string
        }
        Returns: boolean
      }
      current_user_can_recruiter_opportunity_action: {
        Args: {
          _permission: Database["public"]["Enums"]["recruiter_workspace_permission"]
          _recruiter_id: string
        }
        Returns: boolean
      }
      current_user_can_recruiter_referral_action: {
        Args: {
          _permission: Database["public"]["Enums"]["recruiter_workspace_permission"]
          _recruiter_id: string
        }
        Returns: boolean
      }
      current_user_can_recruiter_staff_report_action: {
        Args: {
          _permission: Database["public"]["Enums"]["recruiter_workspace_permission"]
          _recruiter_id: string
        }
        Returns: boolean
      }
      current_user_can_recruiter_team_action: {
        Args: {
          _permission: Database["public"]["Enums"]["recruiter_workspace_permission"]
          _recruiter_id: string
        }
        Returns: boolean
      }
      current_user_can_use_agency_delegation: {
        Args: { _delegation_id: string; _driver_user_id: string }
        Returns: boolean
      }
      current_user_has_agency_permission: {
        Args: {
          _agency_id: string
          _permission: Database["public"]["Enums"]["agency_workspace_permission"]
        }
        Returns: boolean
      }
      current_user_has_recruiter_permission: {
        Args: {
          _permission: Database["public"]["Enums"]["recruiter_workspace_permission"]
          _recruiter_id: string
        }
        Returns: boolean
      }
      d_conversation_pair_blocked: {
        Args: { _driver: string; _recruiter: string }
        Returns: boolean
      }
      d_in_app_notification_allowed: {
        Args: { _type: string; _user: string }
        Returns: boolean
      }
      d_safe_display_label: { Args: { _value: string }; Returns: string }
      d_telegram_conversation_allowed: {
        Args: { _user: string }
        Returns: boolean
      }
      decide_assistant_pay_edit: {
        Args: { _approve: boolean; _request_id: string }
        Returns: string
      }
      decide_load_accessorial: {
        Args: {
          _accessorial_id: string
          _approve: boolean
          _recruiter_id: string
        }
        Returns: Json
      }
      decline_conversation_thread: {
        Args: { _thread_id: string }
        Returns: string
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      delete_fleet_asset: {
        Args: { _id: string; _recruiter_id: string }
        Returns: boolean
      }
      delete_my_professional_profile: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      delete_recruiter_opportunity: {
        Args: { p_opportunity_id: string }
        Returns: Json
      }
      delete_safety_driver_expiry: {
        Args: { _id: string; _recruiter_id: string }
        Returns: boolean
      }
      disable_owner_qa_persona: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      dispatch_add_handoff: {
        Args: { _note: string; _open_items?: string; _recruiter_id: string }
        Returns: Json
      }
      dispatch_create_driver_load: {
        Args: {
          _deadhead_miles?: number
          _deadhead_rate_per_mile?: number
          _detention_fee?: number
          _driver_user_id: string
          _dropoff_date?: string
          _dropoff_location: string
          _estimated_pay?: number
          _flat_rate_amount?: number
          _idempotency_key: string
          _load_date: string
          _load_reference?: string
          _loaded_miles?: number
          _notes?: string
          _other_fees?: number
          _pay_model?: string
          _pickup_location: string
          _rate_per_mile?: number
          _recruiter_id: string
          _relationship_id: string
          _source_channel: string
          _total_miles?: number
          _wait_fee?: number
        }
        Returns: {
          accessorials_amount: number | null
          actual_pay_received: number | null
          assistant_delegate_id: string | null
          broker_id: string | null
          broker_name_raw: string | null
          carrier_driver_relationship_id: string | null
          created_at: string
          created_by_user_id: string | null
          deadhead_miles: number
          deadhead_pay_amount: number | null
          deadhead_pay_status: string | null
          deadhead_rate_per_mile: number | null
          detention_fee: number
          driver_responded_at: string | null
          driver_response_note: string | null
          driver_response_status: string | null
          dropoff_date: string | null
          dropoff_location: string
          estimated_pay: number | null
          flat_rate_amount: number | null
          fuel_surcharge_amount: number | null
          gross_revenue: number | null
          hourly_rate: number | null
          id: string
          invoice_submitted_date: string | null
          lifecycle_stage: string | null
          lifecycle_updated_at: string | null
          linehaul_amount: number | null
          load_date: string
          load_reference: string | null
          loaded_miles: number
          notes: string | null
          origin_channel: string
          other_fees: number
          overtime_hours: number | null
          paid_date: string | null
          paid_stop_count: number | null
          pay_model: string | null
          pay_percentage: number | null
          payment_due_date: string | null
          payment_notes: string | null
          payment_status: string
          per_stop_amount: number | null
          pickup_location: string
          pod_submitted_date: string | null
          rate_per_mile: number
          regular_hours: number | null
          short_paid_amount: number | null
          status: string
          total_miles: number | null
          updated_at: string
          updated_by_user_id: string | null
          user_id: string
          wait_fee: number
        }
        SetofOptions: {
          from: "*"
          to: "loads"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      dispatch_mini_assert_scope: {
        Args: {
          _permission?: Database["public"]["Enums"]["recruiter_workspace_permission"]
          _recruiter_id: string
          _relationship_id?: string
        }
        Returns: string
      }
      dispatch_mini_create: {
        Args: {
          _idempotency_key: string
          _payload: Json
          _recruiter_id: string
          _relationship_id: string
        }
        Returns: Json
      }
      dispatch_mini_read: {
        Args: {
          _as_of?: string
          _bucket?: string
          _driver_offset?: number
          _limit?: number
          _offset?: number
          _recruiter_id: string
          _relationship_id?: string
          _status?: string
        }
        Returns: Json
      }
      dispatch_mini_status: {
        Args: {
          _actual_delivery_date: string
          _expected_status: string
          _idempotency_key: string
          _load_id: string
          _local_today: string
          _new_status: string
          _recruiter_id: string
          _relationship_id: string
        }
        Returns: Json
      }
      dispatch_ops_board: { Args: { _recruiter_id: string }; Returns: Json }
      dispatch_resolve_exception: {
        Args: {
          _kind: string
          _load_id: string
          _note?: string
          _recruiter_id: string
        }
        Returns: Json
      }
      dispatch_settlement_packet: {
        Args: {
          _from: string
          _recruiter_id: string
          _relationship_id: string
          _to: string
        }
        Returns: Json
      }
      dispatch_update_driver_load_status: {
        Args: {
          _driver_user_id: string
          _idempotency_key: string
          _load_id: string
          _new_status: string
          _recruiter_id: string
          _relationship_id: string
          _source_channel: string
        }
        Returns: {
          accessorials_amount: number | null
          actual_pay_received: number | null
          assistant_delegate_id: string | null
          broker_id: string | null
          broker_name_raw: string | null
          carrier_driver_relationship_id: string | null
          created_at: string
          created_by_user_id: string | null
          deadhead_miles: number
          deadhead_pay_amount: number | null
          deadhead_pay_status: string | null
          deadhead_rate_per_mile: number | null
          detention_fee: number
          driver_responded_at: string | null
          driver_response_note: string | null
          driver_response_status: string | null
          dropoff_date: string | null
          dropoff_location: string
          estimated_pay: number | null
          flat_rate_amount: number | null
          fuel_surcharge_amount: number | null
          gross_revenue: number | null
          hourly_rate: number | null
          id: string
          invoice_submitted_date: string | null
          lifecycle_stage: string | null
          lifecycle_updated_at: string | null
          linehaul_amount: number | null
          load_date: string
          load_reference: string | null
          loaded_miles: number
          notes: string | null
          origin_channel: string
          other_fees: number
          overtime_hours: number | null
          paid_date: string | null
          paid_stop_count: number | null
          pay_model: string | null
          pay_percentage: number | null
          payment_due_date: string | null
          payment_notes: string | null
          payment_status: string
          per_stop_amount: number | null
          pickup_location: string
          pod_submitted_date: string | null
          rate_per_mile: number
          regular_hours: number | null
          short_paid_amount: number | null
          status: string
          total_miles: number | null
          updated_at: string
          updated_by_user_id: string | null
          user_id: string
          wait_fee: number
        }
        SetofOptions: {
          from: "*"
          to: "loads"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      dispatcher_facility_warnings: {
        Args: { _recruiter_id: string }
        Returns: Json
      }
      dispatcher_proof_metrics: {
        Args: { _recruiter_id: string }
        Returns: Json
      }
      dispatcher_proof_resolve: {
        Args: { _slug: string; _token: string }
        Returns: string
      }
      dispute_driver_report_rating: {
        Args: { _note: string; _rating_id: string }
        Returns: Json
      }
      driver_advance_lifecycle: {
        Args: { _action: string; _load_id: string }
        Returns: Json
      }
      driver_bonus_criteria_json: {
        Args: {
          b: Omit<
            Database["public"]["Tables"]["driver_bonus_criteria"]["Row"],
            Database["public"]["Tables"]["driver_bonus_criteria"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      driver_can_access_opportunity: {
        Args: { _opportunity_id: string; _recruiter_id: string }
        Returns: boolean
      }
      driver_conversation_labels: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_name: string
          opportunity_title: string
          recruiter_name: string
          thread_id: string
        }[]
      }
      driver_conversation_sender_labels: {
        Args: Record<PropertyKey, never>
        Returns: {
          sender_name: string
          sender_user_id: string
          thread_id: string
        }[]
      }
      driver_decide_delegation: {
        Args: { _approve: boolean; _id: string }
        Returns: {
          agency_id: string
          client_request_id: string | null
          created_at: string
          created_by_user_id: string
          decided_at: string | null
          driver_user_id: string
          id: string
          member_invite_email: string
          member_user_id: string
          requested_permissions: NonNullable<Json>
          status: Database["public"]["Enums"]["agency_delegation_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "agency_delegation_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      driver_has_active_pro: { Args: { _driver: string }; Returns: boolean }
      driver_loads_page: {
        Args: {
          _driver_user_id: string
          _from?: string
          _limit?: number
          _offset?: number
          _to?: string
        }
        Returns: Json
      }
      driver_own_opportunity_display: {
        Args: Record<PropertyKey, never>
        Returns: {
          admin_review_status: string
          company_name: string
          hiring_city: string
          hiring_state: string
          opportunity_id: string
          status: string
          title: string
        }[]
      }
      driver_report_card_categories: {
        Args: { _driver_user_id: string }
        Returns: Json
      }
      driver_report_card_resolve: {
        Args: { _slug: string; _token: string }
        Returns: string
      }
      driver_report_rating_json: {
        Args: {
          r: Omit<
            Database["public"]["Tables"]["driver_report_ratings"]["Row"],
            Database["public"]["Tables"]["driver_report_ratings"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      driver_respond_to_load: {
        Args: { _accept: boolean; _load_id: string; _note?: string }
        Returns: Json
      }
      driver_respond_to_work_item: {
        Args: { _id: string; _response: string }
        Returns: string
      }
      driver_save_facility_memory: {
        Args: {
          _dont_send_again: boolean
          _load_id: string
          _note: string
          _rating: number
          _tags: string[]
        }
        Returns: Json
      }
      effective_recruiter_active_opportunity_limit: {
        Args: { _recruiter_id: string }
        Returns: number
      }
      effective_recruiter_tier: {
        Args: { _recruiter_id: string }
        Returns: string
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      ensure_my_recruiter_setup_state: {
        Args: Record<PropertyKey, never>
        Returns: {
          capability_status: string
          eligibility_state: string
          missing_requirements: string[]
          profile_created: boolean
          profile_id: string
          user_id: string
        }[]
      }
      expire_my_driver_pro_grant: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      expire_my_plan_trials: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      expire_stale_contact_requests: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      fail_recruiter_checkout_intent: {
        Args: {
          _claim_token: string
          _error_code: string
          _intent_id: string
          _terminal: boolean
        }
        Returns: {
          outcome: string
          reason: string
        }[]
      }
      fail_stripe_webhook_event: {
        Args: {
          p_claim_token: string
          p_error_code: string
          p_event_id: string
        }
        Returns: boolean
      }
      feedback_unread_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      finalize_my_account_data_deletion: {
        Args: Record<PropertyKey, never>
        Returns: {
          agency_memberships_revoked: number
          deleted_user_id: string
          direct_rows_deleted: number
          relationship_rows_deleted: number
          shared_assignments_cleared: number
        }[]
      }
      get_agency_entitlement: {
        Args: { _agency_id: string }
        Returns: {
          active_client_limit: number | null
          agency_id: string
          created_at: string
          current_period_end: string | null
          id: string
          member_limit: number | null
          plan_key: string
          service_package_limit: number | null
          source: string
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "agency_entitlements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_agency_member_permissions: {
        Args: { _member_id: string }
        Returns: Json
      }
      get_agency_public_view: {
        Args: { _agency_id: string }
        Returns: {
          contact_email: string
          description: string
          id: string
          name: string
          status: string
        }[]
      }
      get_application_contract_summary: {
        Args: { _application_id: string }
        Returns: Json
      }
      get_carrier_driver_mileage_summary: {
        Args: {
          _as_of?: string
          _driver_user_id: string
          _recruiter_id: string
          _relationship_id: string
        }
        Returns: Json
      }
      get_dispatcher_proof_owner: {
        Args: { _recruiter_id: string }
        Returns: Json
      }
      get_dispatcher_proof_public: {
        Args: { _slug?: string; _token?: string }
        Returns: Json
      }
      get_driver_report_card_public: {
        Args: { _slug?: string; _token?: string }
        Returns: Json
      }
      get_driver_report_settings: {
        Args: { _driver_user_id: string }
        Returns: {
          buffer_percent: number
          company_name: string
          company_start_date: string
          currency: string
          federal_tax_percent: number
          include_se_tax: boolean
          se_tax_percent: number
          state_tax_percent: number
          tax_base_type: string
          tax_estimator_enabled: boolean
          week_start_day: string
        }[]
      }
      get_effective_agency_limits: {
        Args: { _agency_id: string }
        Returns: {
          active_client_limit: number
          has_entitlement_row: boolean
          member_limit: number
          plan_key: string
          service_package_limit: number
          status: string
        }[]
      }
      get_my_agency: {
        Args: Record<PropertyKey, never>
        Returns: {
          contact_email: string
          created_at: string
          description: string
          id: string
          my_role: Database["public"]["Enums"]["agency_member_role"]
          name: string
          owner_user_id: string
          status: Database["public"]["Enums"]["agency_status"]
          updated_at: string
        }[]
      }
      get_my_agency_permissions: { Args: { _agency_id: string }; Returns: Json }
      get_my_driver_pro_grant: {
        Args: Record<PropertyKey, never>
        Returns: {
          campaign: string
          claim_deadline: string
          claimed_at: string | null
          created_at: string
          ends_at: string | null
          starts_at: string | null
          status: string
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "driver_pro_grants"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_my_driver_report_card: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_managed_drivers: {
        Args: Record<PropertyKey, never>
        Returns: Json[]
      }
      get_my_marketplace_restrictions: {
        Args: Record<PropertyKey, never>
        Returns: {
          ends_at: string
          restriction: string
          scope: string
          starts_at: string
        }[]
      }
      get_my_plan_trials: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          ends_at: string
          family: string
          id: string
          plan_key: string
          started_at: string
          status: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "plan_trials"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_my_professional_profile: {
        Args: Record<PropertyKey, never>
        Returns: {
          availability: string
          bio: string | null
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          display_name: string
          professional_title: string | null
          service_areas: string[]
          services: string[]
          share_contact_details: boolean
          updated_at: string
          user_id: string
          visibility: string
          years_experience: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "professional_profiles"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_my_recruiter_permissions: {
        Args: { _recruiter_id: string }
        Returns: Json
      }
      get_my_recruiter_profile_safe: {
        Args: Record<PropertyKey, never>
        Returns: Json[]
      }
      get_my_recruiter_staff_workspaces: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_name: string
          member_role: Database["public"]["Enums"]["recruiter_member_role"]
          member_since: string
          membership_id: string
          recruiter_id: string
          recruiter_name: string
        }[]
      }
      get_my_recruiter_workspaces: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_name: string
          member_role: Database["public"]["Enums"]["recruiter_member_role"]
          member_since: string
          member_status: Database["public"]["Enums"]["recruiter_member_status"]
          membership_id: string
          owner_user_id: string
          recruiter_id: string
          recruiter_name: string
        }[]
      }
      get_my_user_capabilities: {
        Args: Record<PropertyKey, never>
        Returns: {
          activated_at: string
          capability: Database["public"]["Enums"]["user_capability_type"]
          status: Database["public"]["Enums"]["user_capability_status"]
        }[]
      }
      get_my_waiting_work_item: {
        Args: { _id: string }
        Returns: {
          agency_id: string
          agency_name: string
          created_at: string
          description: string
          due_date: string
          id: string
          last_driver_response: string
          last_driver_response_at: string
          priority: Database["public"]["Enums"]["agency_work_item_priority"]
          status: Database["public"]["Enums"]["agency_work_item_status"]
          title: string
          type: Database["public"]["Enums"]["agency_work_item_type"]
          updated_at: string
        }[]
      }
      get_public_job: { Args: { _opportunity_id: string }; Returns: Json }
      get_public_resource_article: {
        Args: { _slug: string }
        Returns: {
          author_name: string
          content: string
          excerpt: string
          id: string
          meta_description: string
          published_at: string
          seo_title: string
          slug: string
          title: string
          topic_cluster: string
          updated_at: string
        }[]
      }
      get_recruiter_owner_report_data: {
        Args: { _from: string; _recruiter_id: string; _to: string }
        Returns: Json
      }
      get_recruiter_proof_owner: {
        Args: { _recruiter_id: string }
        Returns: Json
      }
      get_recruiter_proof_public: {
        Args: { _slug?: string; _token?: string }
        Returns: Json
      }
      get_recruiter_qa_publication_context: {
        Args: { _recruiter_id: string }
        Returns: {
          is_qa_fixture: boolean
          recruiter_id: string
        }[]
      }
      get_recruiter_referral_settings_for_workspace: {
        Args: { _recruiter_id: string }
        Returns: Json
      }
      get_recruiter_staff_report_export_data: {
        Args: { _from: string; _recruiter_id: string; _to: string }
        Returns: Json
      }
      get_recruiter_staff_report_view_data: {
        Args: { _from: string; _recruiter_id: string; _to: string }
        Returns: Json
      }
      get_recruiter_team_seat_status: {
        Args: { _recruiter_id: string }
        Returns: {
          available_seats: number
          can_invite: boolean
          occupied_seats: number
          seat_limit: number
          within_limit: boolean
        }[]
      }
      get_telegram_opportunity_draft_for_edit: {
        Args: { _draft_id: string }
        Returns: Json
      }
      get_weekly_driver_leaderboard: {
        Args: { _limit?: number }
        Returns: {
          load_points: number
          masked_display_name: string
          parking_points: number
          rank: number
          streak_days: number
          tier: string
          total_points: number
          user_id: string
          weekly_points: number
        }[]
      }
      grant_qa_opportunity_test_access: {
        Args: {
          _driver_user_id: string
          _duration_minutes?: number
          _opportunity_id: string
        }
        Returns: string
      }
      has_my_active_driver_capability: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      has_paid_agency_access: { Args: { _uid: string }; Returns: boolean }
      invalidate_business_checkout_ready_claim: {
        Args: {
          _context: string
          _error_code: string
          _generation: number
          _plan_key: string
          _session_id: string
          _subject_id: string
          _user_id: string
        }
        Returns: {
          outcome: string
          reason: string
        }[]
      }
      invalidate_recruiter_checkout_ready_intent: {
        Args: {
          _customer_id: string
          _error_code: string
          _generation: number
          _intent_id: string
          _plan: string
          _recruiter_id: string
          _session_id: string
          _user_id: string
        }
        Returns: {
          outcome: string
          reason: string
        }[]
      }
      invite_agency_member: {
        Args: {
          _agency_id: string
          _email: string
          _role?: Database["public"]["Enums"]["agency_member_role"]
        }
        Returns: Json
      }
      invite_assistant: {
        Args: { _email: string; _permissions: Json }
        Returns: Json
      }
      invite_recruiter_member: {
        Args: {
          _email: string
          _recruiter_id: string
          _role?: Database["public"]["Enums"]["recruiter_member_role"]
        }
        Returns: Json
      }
      invite_recruiter_member_with_permissions: {
        Args: {
          _email: string
          _permissions: Json
          _recruiter_id: string
          _role: Database["public"]["Enums"]["recruiter_member_role"]
        }
        Returns: Json
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_agency_member: {
        Args: { _agency_id: string; _uid: string }
        Returns: boolean
      }
      is_agency_owner: {
        Args: { _agency_id: string; _uid: string }
        Returns: boolean
      }
      is_agency_owner_or_admin: {
        Args: { _agency_id: string; _user_id?: string }
        Returns: boolean
      }
      is_application_party: {
        Args: { _application_id: string; _user_id: string }
        Returns: boolean
      }
      is_current_user_recruiter: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_qa_fixture_root: {
        Args: {
          _qa_owner_user_id?: string
          _root_id: string
          _root_kind: string
        }
        Returns: boolean
      }
      is_recruiter_owner: {
        Args: { _recruiter_id: string; _user_id: string }
        Returns: boolean
      }
      is_recruiter_workspace_member: {
        Args: { _recruiter_id: string; _uid: string }
        Returns: boolean
      }
      is_recruiter_workspace_owner: {
        Args: { _recruiter_id: string }
        Returns: boolean
      }
      is_super_admin: { Args: { _user_id: string }; Returns: boolean }
      is_valid_company_phone: { Args: { _phone: string }; Returns: boolean }
      issue_telegram_dispatch_bind_token:
        | { Args: { _recruiter_id: string }; Returns: string }
        | {
            Args: {
              _carrier_driver_relationship_id: string
              _recruiter_id: string
            }
            Returns: string
          }
      issue_telegram_link_token: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      job_search_invitations_available: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      list_agency_audit_log: {
        Args: { _agency_id: string; _limit?: number }
        Returns: {
          action: string
          actor_user_id: string | null
          agency_id: string
          created_at: string
          driver_user_id: string | null
          entity_id: string | null
          entity_type: string
          id: string
          metadata: NonNullable<Json>
          target_user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "agency_audit_log"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_agency_client_requests: {
        Args: { _agency_id: string }
        Returns: {
          assigned_member_user_id: string
          created_at: string
          decided_at: string
          driver_email: string
          driver_name: string
          driver_user_id: string
          id: string
          message: string
          package_name: string
          phone: string
          preferred_contact_method: string
          requested_permissions: Json
          selected_package_id: string
          status: Database["public"]["Enums"]["agency_client_request_status"]
        }[]
      }
      list_agency_clients: {
        Args: { _agency_id: string }
        Returns: {
          delegation_id: string
          driver_email: string
          driver_name: string
          driver_user_id: string
          last_activity_at: string
          member_email: string
          member_user_id: string
          package_id: string
          package_name: string
        }[]
      }
      list_agency_delegations: {
        Args: { _agency_id: string }
        Returns: {
          agency_id: string
          client_request_id: string | null
          created_at: string
          created_by_user_id: string
          decided_at: string | null
          driver_user_id: string
          id: string
          member_invite_email: string
          member_user_id: string
          requested_permissions: NonNullable<Json>
          status: Database["public"]["Enums"]["agency_delegation_status"]
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "agency_delegation_requests"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_agency_members: {
        Args: { _agency_id: string }
        Returns: {
          accepted_at: string
          agency_id: string
          id: string
          invite_email: string
          invited_at: string
          member_user_id: string
          revoked_at: string
          role: Database["public"]["Enums"]["agency_member_role"]
          status: Database["public"]["Enums"]["agency_member_status"]
        }[]
      }
      list_agency_packages_public: {
        Args: { _agency_id: string }
        Returns: {
          agency_id: string
          billing_frequency_display_text: string | null
          created_at: string
          description: string | null
          id: string
          included_services: NonNullable<Json>
          is_active: boolean
          name: string
          price_display_text: string | null
          recommended_permissions: NonNullable<Json>
          sort_order: number
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "agency_service_packages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_agency_reviews_public: {
        Args: { _agency_id: string }
        Returns: {
          average_rating: number
          body: string
          created_at: string
          rating: number
          review_count: number
        }[]
      }
      list_agency_work_items: {
        Args: {
          _agency_id: string
          _assigned_member_user_id?: string
          _driver_user_id?: string
          _status?: Database["public"]["Enums"]["agency_work_item_status"]
        }
        Returns: {
          agency_id: string
          assigned_member_email: string
          assigned_member_user_id: string
          client_request_id: string
          completed_at: string
          created_at: string
          description: string
          driver_email: string
          driver_user_id: string
          due_date: string
          id: string
          priority: Database["public"]["Enums"]["agency_work_item_priority"]
          status: Database["public"]["Enums"]["agency_work_item_status"]
          title: string
          type: Database["public"]["Enums"]["agency_work_item_type"]
        }[]
      }
      list_authorized_professional_profiles: {
        Args: { _user_ids: string[] }
        Returns: {
          availability: string
          bio: string
          contact_email: string
          contact_phone: string
          display_name: string
          professional_title: string
          service_areas: string[]
          services: string[]
          share_contact_details: boolean
          updated_at: string
          user_id: string
          visibility: string
          years_experience: number
        }[]
      }
      list_creator_referral_creators: {
        Args: { _limit?: number }
        Returns: Json
      }
      list_creator_referral_opportunities: {
        Args: { _limit?: number }
        Returns: Json
      }
      list_driver_assistant_audit: {
        Args: { _limit?: number }
        Returns: {
          action: string
          assistant_email: string
          assistant_user_id: string
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          metadata: Json
        }[]
      }
      list_driver_assistant_audit_page: {
        Args: {
          _days?: number
          _entity?: string
          _limit?: number
          _offset?: number
          _person?: string
        }
        Returns: {
          action: string
          assistant_email: string
          created_at: string
          entity_type: string
          id: string
          total_count: number
        }[]
      }
      list_driver_report_card_eligible_drivers: {
        Args: { _recruiter_id: string }
        Returns: Json
      }
      list_driver_visible_opportunities: {
        Args: { _driver_type?: string; _route_type?: string; _state?: string }
        Returns: {
          actual_benefits: string | null
          admin_review_status: string
          benefits: string | null
          canonical_version: number | null
          carrier_dot_number: string | null
          carrier_mc_number: string | null
          company_name: string
          cpm: number | null
          created_at: string
          deadhead_paid: boolean | null
          description: string | null
          detention_pay: string | null
          dot_mc_verification_status: string | null
          driver_type: string | null
          employment_model: string | null
          equipment_year: string | null
          escrow_amount: number | null
          escrow_amount_frequency: string | null
          escrow_required: boolean
          escrow_required_state: string | null
          estimated_deadhead_miles: number | null
          estimated_loaded_miles: number | null
          estimated_weekly_gross: number | null
          estimated_weekly_miles: number | null
          expires_at: string | null
          featured: boolean
          flat_weekly_pay: number | null
          forced_dispatch: boolean | null
          fuel_paid_by: string | null
          hiring_city: string | null
          hiring_state: string | null
          hiring_states: string[]
          home_time: string | null
          id: string
          insurance_deduction_frequency: string | null
          insurance_deductions: number | null
          last_confirmed_at: string | null
          layover_pay: string | null
          lease_payment: number | null
          lease_payment_frequency: string | null
          maintenance_deduction_frequency: string | null
          maintenance_deductions: number | null
          min_years_experience: number | null
          mixed_pay_components: NonNullable<Json>
          other_deduction_frequency: string | null
          other_deductions: number | null
          other_pay_method_label: string | null
          other_weekly_gross: number | null
          pay_model: string | null
          percentage_basis_label: string | null
          percentage_pay: number | null
          percentage_weekly_revenue_basis: number | null
          pets_allowed: boolean | null
          published_at: string | null
          recruiter_id: string
          required_cdl_class: string | null
          required_endorsements: string[]
          requirements: string | null
          riders_allowed: boolean | null
          route_type: string | null
          salary_amount: number | null
          salary_frequency: string | null
          sign_on_bonus: number | null
          status: string
          team_configuration: string | null
          title: string
          trailer_type: string | null
          transparency_confirmed: boolean
          typical_lanes: string | null
          updated_at: string
          view_count: number
        }[]
        SetofOptions: {
          from: "*"
          to: "opportunities"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_feedback_admin: {
        Args: {
          _category?: string
          _channel?: string
          _cursor_at?: string
          _cursor_id?: string
          _limit?: number
          _role?: string
          _search?: string
          _status?: string
        }
        Returns: {
          admin_notes: string
          admin_reply: string
          alert_sent_at: string
          app_version: string
          category: string
          created_at: string
          device_class: string
          digest_sent_at: string
          id: string
          loads_count: number
          read_at: string
          replied_at: string
          reply_email: string
          resolved_at: string
          response: string
          source_channel: string
          source_company_name: string
          source_page: string
          source_role: string
          source_verified: boolean
          status: string
          user_id: string
        }[]
      }
      list_fleet_assets: {
        Args: { _recruiter_id: string }
        Returns: {
          asset_type: string
          assigned_driver_name: string | null
          created_at: string
          created_by: string | null
          id: string
          inspection_expiry: string | null
          insurance_expiry: string | null
          notes: string | null
          recruiter_id: string
          registration_expiry: string | null
          status: string
          unit_number: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "carrier_fleet_assets"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_my_agency_client_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          agency_id: string
          agency_name: string
          created_at: string
          decided_at: string
          id: string
          message: string
          package_name: string
          selected_package_id: string
          status: Database["public"]["Enums"]["agency_client_request_status"]
        }[]
      }
      list_my_assistant_audit: {
        Args: { _limit?: number }
        Returns: {
          action: string
          created_at: string
          driver_email: string
          driver_user_id: string
          entity_id: string
          entity_type: string
          id: string
          metadata: Json
        }[]
      }
      list_my_assistant_audit_page: {
        Args: {
          _days?: number
          _entity?: string
          _limit?: number
          _offset?: number
          _person?: string
        }
        Returns: {
          action: string
          created_at: string
          driver_email: string
          entity_type: string
          id: string
          total_count: number
        }[]
      }
      list_my_assistants: { Args: Record<PropertyKey, never>; Returns: Json[] }
      list_my_assistants_with_source: {
        Args: Record<PropertyKey, never>
        Returns: Json[]
      }
      list_my_company_driver_bonus_criteria: {
        Args: { _recruiter_id: string }
        Returns: Json
      }
      list_my_company_driver_report_ratings: {
        Args: { _recruiter_id: string }
        Returns: Json
      }
      list_my_driver_agency_audit_log: {
        Args: { _limit?: number }
        Returns: {
          action: string
          actor_user_id: string | null
          agency_id: string
          created_at: string
          driver_user_id: string | null
          entity_id: string | null
          entity_type: string
          id: string
          metadata: NonNullable<Json>
          target_user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "agency_audit_log"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_my_driver_referrals: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: string
          last_status_at: string
          opportunity_company_name: string
          opportunity_hiring_city: string
          opportunity_hiring_state: string
          opportunity_id: string
          opportunity_title: string
          recruiter_id: string
          referred_driver_name: string
          referred_driver_user_id: string
          referring_driver_id: string
          status: string
          updated_at: string
        }[]
      }
      list_my_job_search_invitations: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      list_my_pending_assistant_invites: {
        Args: Record<PropertyKey, never>
        Returns: {
          driver_user_id: string
          id: string
          invite_email: string
          invited_at: string
          permissions: Json
        }[]
      }
      list_my_pending_delegations: {
        Args: Record<PropertyKey, never>
        Returns: {
          agency_id: string
          agency_name: string
          client_request_id: string
          created_at: string
          id: string
          member_email: string
          member_name: string
          member_user_id: string
          package_name: string
          requested_permissions: Json
          status: Database["public"]["Enums"]["agency_delegation_status"]
        }[]
      }
      list_my_pending_recruiter_invites: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_name: string
          id: string
          invite_email: string
          invite_expires_at: string
          invited_at: string
          permissions: Json
          recruiter_id: string
          role: string
        }[]
      }
      list_my_waiting_work_items: {
        Args: Record<PropertyKey, never>
        Returns: {
          agency_id: string
          agency_name: string
          created_at: string
          description: string
          due_date: string
          id: string
          priority: Database["public"]["Enums"]["agency_work_item_priority"]
          title: string
          type: Database["public"]["Enums"]["agency_work_item_type"]
          updated_at: string
        }[]
      }
      list_public_jobs: { Args: Record<PropertyKey, never>; Returns: Json }
      list_public_opportunity_teasers: {
        Args: {
          _driver_type?: string
          _limit?: number
          _opportunity_id?: string
          _route_type?: string
          _state?: string
        }
        Returns: {
          company_name: string
          cpm: number
          deadhead_paid: boolean
          driver_type: string
          employment_model: string
          estimated_deadhead_miles: number
          estimated_loaded_miles: number
          estimated_weekly_gross: number
          estimated_weekly_miles: number
          featured: boolean
          flat_weekly_pay: number
          has_additional_requirements: boolean
          hiring_city: string
          hiring_state: string
          hiring_states: string[]
          home_time: string
          id: string
          min_years_experience: number
          other_pay_method_label: string
          pay_model: string
          percentage_basis_label: string
          percentage_pay: number
          published_at: string
          required_cdl_class: string
          required_endorsements: string[]
          route_type: string
          salary_amount: number
          salary_frequency: string
          sign_on_bonus: number
          team_configuration: string
          title: string
          trailer_type: string
          typical_lanes: string
        }[]
      }
      list_public_resource_articles: {
        Args: { _limit?: number }
        Returns: {
          excerpt: string
          id: string
          published_at: string
          slug: string
          title: string
          topic_cluster: string
        }[]
      }
      list_recruiter_application_summaries: {
        Args: { _recruiter_id: string }
        Returns: {
          created_at: string
          id: string
          opportunity_id: string
          status: string
          updated_at: string
        }[]
      }
      list_recruiter_applications_safe: {
        Args: { _recruiter_id: string }
        Returns: Json[]
      }
      list_recruiter_contract_pipeline_safe: {
        Args: { _recruiter_id: string }
        Returns: Json[]
      }
      list_recruiter_job_search_cards: {
        Args: {
          _after_card_id?: string
          _after_published_at?: string
          _limit?: number
          _recruiter_id: string
        }
        Returns: Json
      }
      list_recruiter_members: {
        Args: { _recruiter_id: string }
        Returns: {
          accepted_at: string
          invite_email: string
          invite_expires_at: string
          invited_at: string
          member_role: Database["public"]["Enums"]["recruiter_member_role"]
          member_status: Database["public"]["Enums"]["recruiter_member_status"]
          member_user_id: string
          membership_id: string
          recruiter_id: string
          revoked_at: string
        }[]
      }
      list_recruiter_referrals_safe: {
        Args: { _recruiter_id: string }
        Returns: Json[]
      }
      list_recruiter_reviews: { Args: { _recruiter_id: string }; Returns: Json }
      list_recruiter_staff_settlement_relationships: {
        Args: { _recruiter_id: string }
        Returns: {
          accepted_at: string
          driver_name: string
          driver_user_id: string
          invited_at: string
          relationship_id: string
        }[]
      }
      list_recruiter_team_members_safe: {
        Args: { _recruiter_id: string }
        Returns: {
          accepted_at: string
          invite_email: string
          invite_expires_at: string
          invited_at: string
          member_role: Database["public"]["Enums"]["recruiter_member_role"]
          member_status: Database["public"]["Enums"]["recruiter_member_status"]
          member_user_id: string
          membership_id: string
          permissions: Json
          revoked_at: string
        }[]
      }
      list_safety_cancel_notes: {
        Args: { _recruiter_id: string }
        Returns: {
          created_at: string
          id: string
          load_id: string
          reason: string
        }[]
      }
      list_safety_driver_expiry: {
        Args: { _recruiter_id: string }
        Returns: {
          annual_review_expiry: string | null
          cdl_expiry: string | null
          created_at: string
          created_by: string | null
          driver_name: string
          id: string
          medical_expiry: string | null
          recruiter_id: string
          status: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "safety_driver_expiry"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_safety_incidents: {
        Args: { _recruiter_id: string }
        Returns: {
          created_at: string
          created_by: string | null
          driver_name: string
          follow_up_due: string | null
          id: string
          incident_date: string
          incident_type: string
          recruiter_id: string
          status: string
          summary: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "safety_incidents"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_telegram_dispatch_groups: {
        Args: { _recruiter_id: string }
        Returns: Json
      }
      locked_batch_b1_can_dispatch: {
        Args: { _recruiter_id: string }
        Returns: boolean
      }
      locked_batch_b1_can_view_dispatch: {
        Args: { _recruiter_id: string }
        Returns: boolean
      }
      log_assistant_action: {
        Args: {
          _action: string
          _driver: string
          _entity_id?: string
          _entity_type?: string
          _metadata?: Json
        }
        Returns: string
      }
      log_recruiter_contact_attempt: {
        Args: {
          _application_id: string
          _channel?: string
          _kind: string
          _recruiter_id: string
        }
        Returns: boolean
      }
      manage_my_job_search_card: {
        Args: {
          _action: string
          _client_command_id?: string
          _consent_version?: string
          _expected_revision?: number
          _payload?: Json
        }
        Returns: Json
      }
      mark_all_notifications_read: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      mark_notification_read: {
        Args: { notification_id: string }
        Returns: undefined
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      my_creator_referral_dashboard: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      my_dispatcher_review_state: {
        Args: { _slug?: string; _token?: string }
        Returns: Json
      }
      my_referral_bonus_terms: { Args: { _referral_id: string }; Returns: Json }
      my_verified_hire_review_status: {
        Args: { _application_id: string }
        Returns: Json
      }
      notification_category: { Args: { _type: string }; Returns: string }
      opportunity_publication_blockers: {
        Args: {
          o: Omit<
            Database["public"]["Tables"]["opportunities"]["Row"],
            Database["public"]["Tables"]["opportunities"]["ComputedFields"]
          >
        }
        Returns: string[]
      }
      owner_qa_apply_relationship_scenario: {
        Args: { _scenario: string }
        Returns: Json
      }
      owner_qa_clear_relationship_scenario: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      owner_qa_fixture_reset: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      owner_qa_fixture_reset_preview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      owner_qa_relationship_scenario_state: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      parking_aggregate_signal: {
        Args: Record<PropertyKey, never>
        Returns: {
          confidence: string
          parking_id: string
          reports: number
          status: string
        }[]
      }
      persist_my_recruiter_profile: {
        Args: {
          _company_address: string
          _company_city: string
          _company_name: string
          _company_phone: string
          _company_state: string
          _company_type: string
          _company_website: string
          _dot_number: string
          _driver_types_hired: string[]
          _equipment_types: string[]
          _hiring_states: string[]
          _mc_number: string
          _recruiter_email: string
          _recruiter_name: string
          _recruiter_phone: string
        }
        Returns: {
          company_name: string
          company_type: string
          dot_number: string
          id: string
          mc_number: string
          recruiter_email: string
          recruiter_name: string
        }[]
      }
      platform_referral_mark_paid: {
        Args: { _credit_amount_cents: number; _referral_id: string }
        Returns: string
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      recompute_broker_stats: { Args: { _user_id: string }; Returns: undefined }
      recompute_lane_stats: { Args: { _user_id: string }; Returns: undefined }
      recompute_operating_metrics: {
        Args: { _user_id: string }
        Returns: undefined
      }
      recompute_personal_intelligence: {
        Args: { _user_id: string }
        Returns: undefined
      }
      record_driver_application_response: {
        Args: { application_id: string; note?: string; response_type: string }
        Returns: string
      }
      record_safety_cancel_note: {
        Args: { _load_id: string; _reason: string; _recruiter_id: string }
        Returns: string
      }
      recruiter_application_authorized_context: {
        Args: {
          _application_id: string
          _permission: Database["public"]["Enums"]["recruiter_workspace_permission"]
        }
        Returns: {
          recruiter_id: string
        }[]
      }
      recruiter_contract_application_context: {
        Args: {
          _application_id: string
          _permission: Database["public"]["Enums"]["recruiter_workspace_permission"]
        }
        Returns: {
          recruiter_id: string
        }[]
      }
      recruiter_contract_authorized_context: {
        Args: {
          _contract_id: string
          _permission: Database["public"]["Enums"]["recruiter_workspace_permission"]
        }
        Returns: {
          application_id: string
          recruiter_id: string
        }[]
      }
      recruiter_driver_timeline: {
        Args: { _driver_user_id: string; _recruiter_id: string }
        Returns: Json
      }
      recruiter_effective_tier_in: {
        Args: { _recruiter_id: string; _tiers: string[] }
        Returns: boolean
      }
      recruiter_has_priority_plan: {
        Args: { _recruiter_id: string }
        Returns: boolean
      }
      recruiter_plan_limit: { Args: { _plan: string }; Returns: number }
      recruiter_profile_can_manage_opportunities: {
        Args: { _recruiter_id: string }
        Returns: boolean
      }
      recruiter_proof_resolve: {
        Args: { _slug: string; _token: string }
        Returns: string
      }
      recruiter_proof_scores: { Args: { _recruiter_id: string }; Returns: Json }
      recruiter_referral_authorized_context: {
        Args: {
          _permission: Database["public"]["Enums"]["recruiter_workspace_permission"]
          _referral_id: string
        }
        Returns: {
          recruiter_id: string
        }[]
      }
      recruiter_team_occupied_seats: {
        Args: { _recruiter_id: string }
        Returns: number
      }
      recruiter_team_seat_limit: {
        Args: { _recruiter_id: string }
        Returns: number
      }
      recruiter_team_workspace_within_limit: {
        Args: { _recruiter_id: string }
        Returns: boolean
      }
      referral_status_rank: { Args: { _s: string }; Returns: number }
      refresh_hire_onboarding: {
        Args: { _application_id: string }
        Returns: Json
      }
      release_business_checkout_claim: {
        Args: {
          _claim_token: string
          _context: string
          _error_code: string
          _terminal: boolean
          _user_id: string
        }
        Returns: {
          outcome: string
          reason: string
        }[]
      }
      renew_opportunity_listing: {
        Args: { _opportunity_id: string }
        Returns: Json
      }
      report_dispatcher_review: { Args: { _review_id: string }; Returns: Json }
      report_recruiter_review: {
        Args: { _details?: string; _reason: string; _review_id: string }
        Returns: string
      }
      request_assistant_pay_edit: {
        Args: {
          _driver: string
          _entity_id: string
          _entity_type: string
          _field: string
          _new: string
          _old: string
        }
        Returns: string
      }
      request_driver_contact: {
        Args: { application_id: string; recruiter_note?: string }
        Returns: string
      }
      resolve_agency_slug: { Args: { _slug: string }; Returns: string }
      resolve_recruiter_actor_for_user: {
        Args: { _user_id: string }
        Returns: {
          active_opportunity_count: number
          can_manage_opportunities: boolean
          recruiter_id: string
          role: string
          workspace_name: string
        }[]
      }
      respond_job_search_invitation: {
        Args: { _invitation_id: string; _response: string }
        Returns: Json
      }
      respond_to_contact_request: {
        Args: { decision: string; driver_note?: string; request_id: string }
        Returns: undefined
      }
      respond_to_dispatcher_review: {
        Args: { _response: string; _review_id: string }
        Returns: Json
      }
      respond_to_driver_report_dispute: {
        Args: { _rating_id: string; _response: string }
        Returns: Json
      }
      respond_to_recruiter_review: {
        Args: {
          _claims_resolution?: boolean
          _response: string
          _review_id: string
        }
        Returns: Json
      }
      resubmit_recruiter_profile: {
        Args: { profile_id: string }
        Returns: undefined
      }
      revoke_agency_delegation: {
        Args: { _delegation_id: string }
        Returns: {
          agency_id: string
          client_request_id: string | null
          created_at: string
          created_by_user_id: string
          decided_at: string | null
          driver_user_id: string
          id: string
          member_invite_email: string
          member_user_id: string
          requested_permissions: NonNullable<Json>
          status: Database["public"]["Enums"]["agency_delegation_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "agency_delegation_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      revoke_agency_member: { Args: { _member_id: string }; Returns: undefined }
      revoke_assistant: { Args: { _id: string }; Returns: undefined }
      revoke_direct_assistants_on_driver_pro_end: {
        Args: { _driver_user_id: string }
        Returns: number
      }
      revoke_dispatcher_proof_share_link: {
        Args: { _recruiter_id: string }
        Returns: Json
      }
      revoke_my_driver_report_card_share_link: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      revoke_my_telegram_link: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      revoke_qa_opportunity_test_access: {
        Args: { _driver_user_id: string; _opportunity_id: string }
        Returns: boolean
      }
      revoke_recruiter_member: { Args: { _member_id: string }; Returns: Json }
      revoke_recruiter_proof_share_link: {
        Args: { _recruiter_id: string }
        Returns: Json
      }
      revoke_telegram_dispatch_group: {
        Args: { _binding_id: string; _recruiter_id: string }
        Returns: boolean
      }
      rotate_dispatcher_proof_share_link: {
        Args: { _recruiter_id: string }
        Returns: Json
      }
      rotate_my_driver_report_card_share_link: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      rotate_recruiter_proof_share_link: {
        Args: { _recruiter_id: string }
        Returns: Json
      }
      save_telegram_opportunity_draft_payload: {
        Args: { _draft_id: string; _payload: Json }
        Returns: Json
      }
      send_job_search_invitation: {
        Args: {
          _card_id: string
          _client_command_id: string
          _message: string
          _opportunity_id: string
          _recruiter_id: string
        }
        Returns: Json
      }
      set_agency_client_request_status: {
        Args: {
          _assigned_member_user_id?: string
          _id: string
          _status: Database["public"]["Enums"]["agency_client_request_status"]
        }
        Returns: {
          agency_id: string
          assigned_member_user_id: string | null
          created_at: string
          decided_at: string | null
          decided_by_user_id: string | null
          driver_user_id: string
          id: string
          message: string | null
          phone: string | null
          preferred_contact_method: string | null
          requested_permissions: NonNullable<Json>
          selected_package_id: string | null
          status: Database["public"]["Enums"]["agency_client_request_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "agency_client_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_agency_member_permissions: {
        Args: { _member_id: string; _permissions: Json }
        Returns: Json
      }
      set_agency_slug: {
        Args: { _agency_id: string; _slug: string }
        Returns: string
      }
      set_assistant_preset_expiry: {
        Args: { _delegate_id: string; _expires_at: string; _preset: string }
        Returns: Json
      }
      set_owner_qa_persona: {
        Args: { _domain: string; _persona: string }
        Returns: {
          domain: string
          expires_at: string
          persona: string
        }[]
      }
      set_recruiter_member_permissions: {
        Args: { _member_id: string; _permissions: Json }
        Returns: Json
      }
      set_recruiter_member_role: {
        Args: {
          _member_id: string
          _role: Database["public"]["Enums"]["recruiter_member_role"]
        }
        Returns: Json
      }
      settlement_accept_my_carrier_relationship: {
        Args: { _relationship_id: string }
        Returns: {
          accepted_at: string | null
          created_at: string
          created_by_user_id: string
          driver_user_id: string
          employment_start_date: string | null
          ended_at: string | null
          id: string
          invited_at: string
          recruiter_id: string
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "carrier_driver_relationships"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settlement_add_draft_item: {
        Args: {
          _amount: number
          _category: string
          _deadhead_miles_snapshot?: number
          _delivery_date_snapshot?: string
          _description: string
          _destination_snapshot?: string
          _eligible_revenue_snapshot?: number
          _item_type: string
          _load_reference_snapshot?: string
          _loaded_miles_snapshot?: number
          _origin_snapshot?: string
          _pay_method?: string
          _payable_miles_snapshot?: number
          _pickup_date_snapshot?: string
          _quantity?: number
          _rate?: number
          _settlement_id: string
          _sort_order?: number
          _unit_label?: string
        }
        Returns: {
          amount: number
          category: string | null
          created_at: string
          created_by_user_id: string
          deadhead_miles_snapshot: number | null
          delivery_date_snapshot: string | null
          description: string | null
          destination_snapshot: string | null
          eligible_revenue_snapshot: number | null
          expected_amount_snapshot: number | null
          id: string
          item_type: string
          load_reference_snapshot: string | null
          loaded_miles_snapshot: number | null
          origin_snapshot: string | null
          pay_method: string | null
          payable_miles_snapshot: number | null
          pickup_date_snapshot: string | null
          quantity: number | null
          rate: number | null
          settlement_id: string
          sort_order: number
          unit_label: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "driver_settlement_items"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settlement_clear_load_match: {
        Args: { _settlement_item_id: string }
        Returns: string
      }
      settlement_confirm_load_match: {
        Args: { _driver_load_id: string; _settlement_item_id: string }
        Returns: {
          confidence: number | null
          created_at: string
          driver_load_id: string
          id: string
          match_state: string
          matched_at: string | null
          matched_by_user_id: string | null
          settlement_item_id: string
        }
        SetofOptions: {
          from: "*"
          to: "driver_settlement_matches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settlement_create_agency_draft: {
        Args: {
          _agency_id: string
          _driver_user_id: string
          _notes?: string
          _pay_date?: string
          _payer_name_snapshot?: string
          _period_end: string
          _period_start: string
          _reported_gross_amount?: number
          _reported_net_amount?: number
          _statement_reference?: string
        }
        Returns: {
          agency_id: string | null
          calculation_version: string
          carrier_driver_relationship_id: string | null
          carrier_recruiter_profile_id: string | null
          created_at: string
          created_by_user_id: string
          driver_user_id: string
          finalized_at: string | null
          finalized_by_user_id: string | null
          id: string
          notes: string | null
          pay_date: string | null
          payer_name_snapshot: string | null
          period_end: string
          period_start: string
          reported_gross_amount: number | null
          reported_net_amount: number | null
          source: string
          source_display_name_snapshot: string | null
          statement_reference: string | null
          status: string
          supersedes_settlement_id: string | null
          updated_at: string
          version_number: number
          voided_at: string | null
          voided_by_user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "driver_settlements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settlement_create_carrier_draft: {
        Args: {
          _driver_user_id: string
          _notes?: string
          _pay_date?: string
          _period_end: string
          _period_start: string
          _recruiter_id: string
          _relationship_id: string
          _reported_gross_amount?: number
          _reported_net_amount?: number
          _statement_reference?: string
        }
        Returns: {
          agency_id: string | null
          calculation_version: string
          carrier_driver_relationship_id: string | null
          carrier_recruiter_profile_id: string | null
          created_at: string
          created_by_user_id: string
          driver_user_id: string
          finalized_at: string | null
          finalized_by_user_id: string | null
          id: string
          notes: string | null
          pay_date: string | null
          payer_name_snapshot: string | null
          period_end: string
          period_start: string
          reported_gross_amount: number | null
          reported_net_amount: number | null
          source: string
          source_display_name_snapshot: string | null
          statement_reference: string | null
          status: string
          supersedes_settlement_id: string | null
          updated_at: string
          version_number: number
          voided_at: string | null
          voided_by_user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "driver_settlements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settlement_create_correction_draft: {
        Args: { _settlement_id: string }
        Returns: {
          agency_id: string | null
          calculation_version: string
          carrier_driver_relationship_id: string | null
          carrier_recruiter_profile_id: string | null
          created_at: string
          created_by_user_id: string
          driver_user_id: string
          finalized_at: string | null
          finalized_by_user_id: string | null
          id: string
          notes: string | null
          pay_date: string | null
          payer_name_snapshot: string | null
          period_end: string
          period_start: string
          reported_gross_amount: number | null
          reported_net_amount: number | null
          source: string
          source_display_name_snapshot: string | null
          statement_reference: string | null
          status: string
          supersedes_settlement_id: string | null
          updated_at: string
          version_number: number
          voided_at: string | null
          voided_by_user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "driver_settlements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settlement_create_driver_imported_draft: {
        Args: {
          _driver_user_id: string
          _notes?: string
          _pay_date?: string
          _payer_name_snapshot?: string
          _period_end: string
          _period_start: string
          _reported_gross_amount?: number
          _reported_net_amount?: number
          _statement_reference?: string
        }
        Returns: {
          agency_id: string | null
          calculation_version: string
          carrier_driver_relationship_id: string | null
          carrier_recruiter_profile_id: string | null
          created_at: string
          created_by_user_id: string
          driver_user_id: string
          finalized_at: string | null
          finalized_by_user_id: string | null
          id: string
          notes: string | null
          pay_date: string | null
          payer_name_snapshot: string | null
          period_end: string
          period_start: string
          reported_gross_amount: number | null
          reported_net_amount: number | null
          source: string
          source_display_name_snapshot: string | null
          statement_reference: string | null
          status: string
          supersedes_settlement_id: string | null
          updated_at: string
          version_number: number
          voided_at: string | null
          voided_by_user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "driver_settlements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settlement_current_user_can_administer_carrier: {
        Args: { _recruiter_id: string }
        Returns: boolean
      }
      settlement_current_user_can_assist_driver: {
        Args: {
          _driver_user_id: string
          _permission: string
          _require_pro?: boolean
        }
        Returns: boolean
      }
      settlement_current_user_can_manage_agency: {
        Args: {
          _agency_id: string
          _driver_user_id: string
          _permission: string
        }
        Returns: boolean
      }
      settlement_current_user_can_manage_carrier: {
        Args: {
          _driver_user_id: string
          _recruiter_id: string
          _relationship_id: string
        }
        Returns: boolean
      }
      settlement_current_user_can_manage_driver_import: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      settlement_current_user_can_recruiter_staff_action: {
        Args: {
          _permission: Database["public"]["Enums"]["recruiter_workspace_permission"]
          _recruiter_id: string
        }
        Returns: boolean
      }
      settlement_current_user_can_recruiter_staff_relationship_action: {
        Args: {
          _driver_user_id: string
          _permission: Database["public"]["Enums"]["recruiter_workspace_permission"]
          _recruiter_id: string
          _relationship_id: string
        }
        Returns: boolean
      }
      settlement_current_user_can_view_settlement: {
        Args: { _settlement_id: string }
        Returns: boolean
      }
      settlement_decline_my_carrier_relationship: {
        Args: { _relationship_id: string }
        Returns: {
          accepted_at: string | null
          created_at: string
          created_by_user_id: string
          driver_user_id: string
          employment_start_date: string | null
          ended_at: string | null
          id: string
          invited_at: string
          recruiter_id: string
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "carrier_driver_relationships"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settlement_delete_draft_item: {
        Args: { _item_id: string }
        Returns: string
      }
      settlement_end_carrier_relationship: {
        Args: { _relationship_id: string }
        Returns: {
          accepted_at: string | null
          created_at: string
          created_by_user_id: string
          driver_user_id: string
          employment_start_date: string | null
          ended_at: string | null
          id: string
          invited_at: string
          recruiter_id: string
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "carrier_driver_relationships"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settlement_finalize_draft: {
        Args: { _settlement_id: string }
        Returns: {
          agency_id: string | null
          calculation_version: string
          carrier_driver_relationship_id: string | null
          carrier_recruiter_profile_id: string | null
          created_at: string
          created_by_user_id: string
          driver_user_id: string
          finalized_at: string | null
          finalized_by_user_id: string | null
          id: string
          notes: string | null
          pay_date: string | null
          payer_name_snapshot: string | null
          period_end: string
          period_start: string
          reported_gross_amount: number | null
          reported_net_amount: number | null
          source: string
          source_display_name_snapshot: string | null
          statement_reference: string | null
          status: string
          supersedes_settlement_id: string | null
          updated_at: string
          version_number: number
          voided_at: string | null
          voided_by_user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "driver_settlements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settlement_invite_carrier_driver: {
        Args: { _driver_user_id: string; _recruiter_id: string }
        Returns: {
          accepted_at: string | null
          created_at: string
          created_by_user_id: string
          driver_user_id: string
          employment_start_date: string | null
          ended_at: string | null
          id: string
          invited_at: string
          recruiter_id: string
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "carrier_driver_relationships"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settlement_refresh_load_match_suggestions: {
        Args: { _settlement_item_id: string }
        Returns: {
          confidence: number | null
          created_at: string
          driver_load_id: string
          id: string
          match_state: string
          matched_at: string | null
          matched_by_user_id: string | null
          settlement_item_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "driver_settlement_matches"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      settlement_reject_load_match: {
        Args: { _driver_load_id: string; _settlement_item_id: string }
        Returns: {
          confidence: number | null
          created_at: string
          driver_load_id: string
          id: string
          match_state: string
          matched_at: string | null
          matched_by_user_id: string | null
          settlement_item_id: string
        }
        SetofOptions: {
          from: "*"
          to: "driver_settlement_matches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settlement_update_draft_header: {
        Args: {
          _notes?: string
          _pay_date?: string
          _payer_name_snapshot?: string
          _period_end: string
          _period_start: string
          _reported_gross_amount?: number
          _reported_net_amount?: number
          _settlement_id: string
          _statement_reference?: string
        }
        Returns: {
          agency_id: string | null
          calculation_version: string
          carrier_driver_relationship_id: string | null
          carrier_recruiter_profile_id: string | null
          created_at: string
          created_by_user_id: string
          driver_user_id: string
          finalized_at: string | null
          finalized_by_user_id: string | null
          id: string
          notes: string | null
          pay_date: string | null
          payer_name_snapshot: string | null
          period_end: string
          period_start: string
          reported_gross_amount: number | null
          reported_net_amount: number | null
          source: string
          source_display_name_snapshot: string | null
          statement_reference: string | null
          status: string
          supersedes_settlement_id: string | null
          updated_at: string
          version_number: number
          voided_at: string | null
          voided_by_user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "driver_settlements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settlement_update_draft_item: {
        Args: {
          _amount: number
          _category: string
          _deadhead_miles_snapshot?: number
          _delivery_date_snapshot?: string
          _description: string
          _destination_snapshot?: string
          _eligible_revenue_snapshot?: number
          _item_id: string
          _item_type: string
          _load_reference_snapshot?: string
          _loaded_miles_snapshot?: number
          _origin_snapshot?: string
          _pay_method?: string
          _payable_miles_snapshot?: number
          _pickup_date_snapshot?: string
          _quantity?: number
          _rate?: number
          _sort_order?: number
          _unit_label?: string
        }
        Returns: {
          amount: number
          category: string | null
          created_at: string
          created_by_user_id: string
          deadhead_miles_snapshot: number | null
          delivery_date_snapshot: string | null
          description: string | null
          destination_snapshot: string | null
          eligible_revenue_snapshot: number | null
          expected_amount_snapshot: number | null
          id: string
          item_type: string
          load_reference_snapshot: string | null
          loaded_miles_snapshot: number | null
          origin_snapshot: string | null
          pay_method: string | null
          payable_miles_snapshot: number | null
          pickup_date_snapshot: string | null
          quantity: number | null
          rate: number | null
          settlement_id: string
          sort_order: number
          unit_label: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "driver_settlement_items"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settlement_void_finalized: {
        Args: { _settlement_id: string }
        Returns: {
          agency_id: string | null
          calculation_version: string
          carrier_driver_relationship_id: string | null
          carrier_recruiter_profile_id: string | null
          created_at: string
          created_by_user_id: string
          driver_user_id: string
          finalized_at: string | null
          finalized_by_user_id: string | null
          id: string
          notes: string | null
          pay_date: string | null
          payer_name_snapshot: string | null
          period_end: string
          period_start: string
          reported_gross_amount: number | null
          reported_net_amount: number | null
          source: string
          source_display_name_snapshot: string | null
          statement_reference: string | null
          status: string
          supersedes_settlement_id: string | null
          updated_at: string
          version_number: number
          voided_at: string | null
          voided_by_user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "driver_settlements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_my_plan_trial: {
        Args: { _family: string }
        Returns: {
          created_at: string
          ends_at: string
          family: string
          id: string
          plan_key: string
          started_at: string
          status: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "plan_trials"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_opportunity_conversation: {
        Args: {
          _client_message_id: string
          _initial_message: string
          _opportunity_id: string
        }
        Returns: string
      }
      submit_agency_client_request: {
        Args: {
          _agency_id: string
          _consent: boolean
          _message: string
          _phone: string
          _preferred_contact_method: string
          _selected_package_id: string
        }
        Returns: {
          agency_id: string
          assigned_member_user_id: string | null
          created_at: string
          decided_at: string | null
          decided_by_user_id: string | null
          driver_user_id: string
          id: string
          message: string | null
          phone: string | null
          preferred_contact_method: string | null
          requested_permissions: NonNullable<Json>
          selected_package_id: string | null
          status: Database["public"]["Enums"]["agency_client_request_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "agency_client_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_agency_review: {
        Args: { _agency_id: string; _body: string; _rating: number }
        Returns: string
      }
      submit_dispatcher_review: {
        Args: {
          _body: string
          _is_anonymous?: boolean
          _rating: number
          _relationship_id: string
        }
        Returns: Json
      }
      submit_driver_report_card_rating: {
        Args: {
          _application_id?: string
          _driver_user_id: string
          _factual_basis: string
          _load_id?: string
          _ratings: Json
          _recruiter_id: string
        }
        Returns: Json
      }
      submit_feedback: {
        Args: {
          _app_version?: string
          _category: string
          _device_class?: string
          _idempotency_key?: string
          _loads_count?: number
          _message: string
          _page?: string
          _source_channel?: string
          _source_role_hint?: string
          _workspace_id?: string
        }
        Returns: {
          duplicate: boolean
          id: string
        }[]
      }
      submit_lead_magnet_signup: {
        Args: {
          _bundle_name?: string
          _bundle_version?: string
          _converted_user_id?: string
          _email: string
          _first_name?: string
          _source_page?: string
          _utm_campaign?: string
          _utm_content?: string
          _utm_medium?: string
          _utm_source?: string
          _utm_term?: string
        }
        Returns: string
      }
      submit_opportunity_application: {
        Args: {
          _availability_confirmed: boolean
          _contact_sharing_consent: boolean
          _idempotency_key: string
          _message: string
          _opportunity_id: string
          _preferred_contact_method: string
          _referral_consent?: boolean
          _requirements_confirmed: boolean
          _share_ref?: string
          _share_source?: string
          _truth_attestation: boolean
        }
        Returns: {
          application_id: string
          application_status: string
          result_code: string
        }[]
      }
      submit_recruiter_review: {
        Args: { _application_id: string; _body: string; _rating: number }
        Returns: Json
      }
      submit_request_info: {
        Args: {
          _contact_sharing_consent: boolean
          _idempotency_key: string
          _opportunity_id: string
          _preferred_contact_method: string
          _question: string
        }
        Returns: {
          application_id: string
          application_status: string
          result_code: string
        }[]
      }
      submit_verified_hire_review: {
        Args: {
          _anonymous?: boolean
          _application_id: string
          _body: string
          _company_rating?: number
          _left_company?: boolean
          _milestone: string
          _rating: number
          _recruiter_rating?: number
        }
        Returns: Json
      }
      telegram_ack_dispatch_review_delivery: {
        Args: { _claim_token: string; _message_id: number; _outbox_id: string }
        Returns: boolean
      }
      telegram_advance_poll_cursor: {
        Args: { _last_update_id: number; _lease_token: string }
        Returns: number
      }
      telegram_bind_dispatch_chat:
        | {
            Args: {
              _chat_type: string
              _recruiter_id: string
              _telegram_chat_id: number
              _telegram_user_id: number
            }
            Returns: {
              bound_at: string
              bound_by_user_id: string | null
              carrier_driver_relationship_id: string | null
              chat_type: string
              id: string
              recruiter_id: string
              revoked_at: string | null
              status: string
              telegram_chat_id: number
            }
            SetofOptions: {
              from: "*"
              to: "telegram_chat_bindings"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              _carrier_driver_relationship_id: string
              _chat_type: string
              _recruiter_id: string
              _telegram_chat_id: number
              _telegram_user_id: number
            }
            Returns: {
              bound_at: string
              bound_by_user_id: string | null
              carrier_driver_relationship_id: string | null
              chat_type: string
              id: string
              recruiter_id: string
              revoked_at: string | null
              status: string
              telegram_chat_id: number
            }
            SetofOptions: {
              from: "*"
              to: "telegram_chat_bindings"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      telegram_chat_migrate: {
        Args: { _new_chat_id: number; _old_chat_id: number }
        Returns: Json
      }
      telegram_claim_conversation_alerts: {
        Args: { _limit?: number }
        Returns: {
          alert_id: string
          opportunity_title: string
          telegram_chat_id: number
          thread_id: string
        }[]
      }
      telegram_claim_conversation_message_deliveries: {
        Args: { _limit?: number }
        Returns: {
          delivery_id: string
          message_body: string
          telegram_chat_id: number
        }[]
      }
      telegram_claim_dispatch_review_delivery: {
        Args: Record<PropertyKey, never>
        Returns: {
          claim_token: string
          expires_at: string
          load_reference: string
          outbox_id: string
          proposal_id: string
          proposed_status: string
          telegram_chat_id: number
        }[]
      }
      telegram_claim_driver_conversation_deliveries: {
        Args: { _limit?: number }
        Returns: {
          company_name: string
          delivery_id: string
          opportunity_title: string
          sender_name: string
          telegram_chat_id: number
          thread_id: string
        }[]
      }
      telegram_claim_load_alerts: {
        Args: { _limit?: number }
        Returns: {
          alert_id: string
          chat_kind: string
          dropoff_location: string
          event_type: string
          load_reference: string
          pickup_date: string
          pickup_location: string
          status: string
          telegram_chat_id: number
        }[]
      }
      telegram_claim_poll_lease: {
        Args: Record<PropertyKey, never>
        Returns: {
          lease_token: string
          next_offset: number
        }[]
      }
      telegram_complete_quick_post_extraction: {
        Args: { _draft_id: string; _error_code: string; _extracted: Json }
        Returns: Json
      }
      telegram_dispatch_create_driver_load: {
        Args: {
          _deadhead_miles?: number
          _deadhead_rate_per_mile?: number
          _detention_fee?: number
          _dropoff_date?: string
          _dropoff_location: string
          _estimated_pay?: number
          _flat_rate_amount?: number
          _idempotency_key: string
          _load_date: string
          _load_reference?: string
          _loaded_miles?: number
          _notes?: string
          _other_fees?: number
          _pay_model?: string
          _pickup_location: string
          _rate_per_mile?: number
          _relationship_id: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _total_miles?: number
          _wait_fee?: number
        }
        Returns: {
          accessorials_amount: number | null
          actual_pay_received: number | null
          assistant_delegate_id: string | null
          broker_id: string | null
          broker_name_raw: string | null
          carrier_driver_relationship_id: string | null
          created_at: string
          created_by_user_id: string | null
          deadhead_miles: number
          deadhead_pay_amount: number | null
          deadhead_pay_status: string | null
          deadhead_rate_per_mile: number | null
          detention_fee: number
          driver_responded_at: string | null
          driver_response_note: string | null
          driver_response_status: string | null
          dropoff_date: string | null
          dropoff_location: string
          estimated_pay: number | null
          flat_rate_amount: number | null
          fuel_surcharge_amount: number | null
          gross_revenue: number | null
          hourly_rate: number | null
          id: string
          invoice_submitted_date: string | null
          lifecycle_stage: string | null
          lifecycle_updated_at: string | null
          linehaul_amount: number | null
          load_date: string
          load_reference: string | null
          loaded_miles: number
          notes: string | null
          origin_channel: string
          other_fees: number
          overtime_hours: number | null
          paid_date: string | null
          paid_stop_count: number | null
          pay_model: string | null
          pay_percentage: number | null
          payment_due_date: string | null
          payment_notes: string | null
          payment_status: string
          per_stop_amount: number | null
          pickup_location: string
          pod_submitted_date: string | null
          rate_per_mile: number
          regular_hours: number | null
          short_paid_amount: number | null
          status: string
          total_miles: number | null
          updated_at: string
          updated_by_user_id: string | null
          user_id: string
          wait_fee: number
        }
        SetofOptions: {
          from: "*"
          to: "loads"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      telegram_dispatch_group_is_connected: {
        Args: { _chat_type: string; _telegram_chat_id: number }
        Returns: boolean
      }
      telegram_dispatch_preselect: {
        Args: { _recruiter_id: string; _telegram_chat_id?: number }
        Returns: Json
      }
      telegram_dispatch_update_driver_load_status: {
        Args: {
          _idempotency_key: string
          _load_id: string
          _new_status: string
          _relationship_id: string
          _telegram_chat_id: number
          _telegram_user_id: number
        }
        Returns: {
          accessorials_amount: number | null
          actual_pay_received: number | null
          assistant_delegate_id: string | null
          broker_id: string | null
          broker_name_raw: string | null
          carrier_driver_relationship_id: string | null
          created_at: string
          created_by_user_id: string | null
          deadhead_miles: number
          deadhead_pay_amount: number | null
          deadhead_pay_status: string | null
          deadhead_rate_per_mile: number | null
          detention_fee: number
          driver_responded_at: string | null
          driver_response_note: string | null
          driver_response_status: string | null
          dropoff_date: string | null
          dropoff_location: string
          estimated_pay: number | null
          flat_rate_amount: number | null
          fuel_surcharge_amount: number | null
          gross_revenue: number | null
          hourly_rate: number | null
          id: string
          invoice_submitted_date: string | null
          lifecycle_stage: string | null
          lifecycle_updated_at: string | null
          linehaul_amount: number | null
          load_date: string
          load_reference: string | null
          loaded_miles: number
          notes: string | null
          origin_channel: string
          other_fees: number
          overtime_hours: number | null
          paid_date: string | null
          paid_stop_count: number | null
          pay_model: string | null
          pay_percentage: number | null
          payment_due_date: string | null
          payment_notes: string | null
          payment_status: string
          per_stop_amount: number | null
          pickup_location: string
          pod_submitted_date: string | null
          rate_per_mile: number
          regular_hours: number | null
          short_paid_amount: number | null
          status: string
          total_miles: number | null
          updated_at: string
          updated_by_user_id: string | null
          user_id: string
          wait_fee: number
        }
        SetofOptions: {
          from: "*"
          to: "loads"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      telegram_fail_dispatch_review_delivery: {
        Args: {
          _claim_token: string
          _failure_code: string
          _outbox_id: string
        }
        Returns: boolean
      }
      telegram_genqa_ack_dispatch_review_delivery: {
        Args: { _claim_token: string; _message_id: number; _outbox_id: string }
        Returns: boolean
      }
      telegram_genqa_claim_dispatch_review_delivery: {
        Args: Record<PropertyKey, never>
        Returns: {
          claim_token: string
          expires_at: string
          load_reference: string
          outbox_id: string
          proposal_id: string
          proposed_status: string
          telegram_chat_id: number
        }[]
      }
      telegram_genqa_fail_dispatch_review_delivery: {
        Args: {
          _claim_token: string
          _failure_code: string
          _outbox_id: string
        }
        Returns: boolean
      }
      telegram_genqa_process_dispatch_group_update: {
        Args: {
          _chat_type: string
          _lease_token: string
          _payload_hash: string
          _proposed_status: string
          _reference: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: {
          expires_at: string
          is_new: boolean
          proposal_id: string
          result_code: string
        }[]
      }
      telegram_genqa_process_dispatch_review_action: {
        Args: {
          _action: string
          _chat_type: string
          _lease_token: string
          _payload_hash: string
          _proposal_id: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: {
          is_new: boolean
          result_code: string
        }[]
      }
      telegram_get_dispatch_guidance: {
        Args: {
          _chat_type: string
          _telegram_chat_id: number
          _telegram_user_id: number
        }
        Returns: boolean
      }
      telegram_granted_doors: {
        Args: { _telegram_user_id: number }
        Returns: Json
      }
      telegram_group_card_get: {
        Args: { _telegram_chat_id: number }
        Returns: Json
      }
      telegram_group_card_record:
        | {
            Args: {
              _last_card_message_id: number
              _load_id: string
              _pinned_message_id: number
              _telegram_chat_id: number
            }
            Returns: undefined
          }
        | {
            Args: {
              _card_text_hash?: string
              _last_card_message_id: number
              _load_id: string
              _pin_warned?: boolean
              _pinned_message_id: number
              _telegram_chat_id: number
            }
            Returns: undefined
          }
      telegram_lifecycle_action: {
        Args: {
          _action: string
          _load_id?: string
          _telegram_chat_id: number
          _telegram_user_id: number
        }
        Returns: Json
      }
      telegram_lifecycle_context: {
        Args: { _telegram_chat_id: number; _telegram_user_id: number }
        Returns: Json
      }
      telegram_lifecycle_document: {
        Args: {
          _caption: string
          _file_id: string
          _file_unique_id: string
          _kind: string
          _message_id: number
          _telegram_chat_id: number
          _telegram_user_id: number
        }
        Returns: Json
      }
      telegram_lifecycle_document_kind: {
        Args: {
          _document_id: string
          _kind: string
          _telegram_chat_id: number
          _telegram_user_id: number
        }
        Returns: Json
      }
      telegram_lifecycle_reminder_failed: {
        Args: { _error_code?: string; _reminder_id: string }
        Returns: undefined
      }
      telegram_lifecycle_reminder_sent: {
        Args: { _reminder_id: string }
        Returns: undefined
      }
      telegram_lifecycle_reminders_due: {
        Args: Record<PropertyKey, never>
        Returns: {
          delivery_date: string
          dropoff: string
          kind: string
          load_id: string
          pass: number
          pickup: string
          pickup_date: string
          reference: string
          reminder_id: string
          stage: string
          telegram_chat_id: number
        }[]
      }
      telegram_mark_conversation_alert_failed: {
        Args: { _alert_id: string; _error_code: string }
        Returns: string
      }
      telegram_mark_conversation_alert_sent: {
        Args: {
          _alert_id: string
          _telegram_chat_id?: number
          _telegram_message_id?: number
        }
        Returns: boolean
      }
      telegram_mark_conversation_message_delivery_failed: {
        Args: { _delivery_id: string; _error_code: string }
        Returns: string
      }
      telegram_mark_conversation_message_delivery_sent: {
        Args: {
          _delivery_id: string
          _telegram_chat_id?: number
          _telegram_message_id?: number
        }
        Returns: boolean
      }
      telegram_mark_driver_conversation_delivery_failed: {
        Args: { _delivery_id: string; _error_code: string }
        Returns: boolean
      }
      telegram_mark_driver_conversation_delivery_sent: {
        Args: { _delivery_id: string; _telegram_message_id?: number }
        Returns: boolean
      }
      telegram_mark_load_alert_failed: {
        Args: { _alert_id: string; _error_code?: string }
        Returns: undefined
      }
      telegram_mark_load_alert_sent: {
        Args: { _alert_id: string; _telegram_message_id?: number }
        Returns: undefined
      }
      telegram_process_bind_update: {
        Args: {
          _chat_type: string
          _lease_token: string
          _payload_hash: string
          _raw_token: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: {
          is_new: boolean
          result_code: string
        }[]
      }
      telegram_process_chat_migration_update: {
        Args: {
          _lease_token: string
          _new_chat_id: number
          _old_chat_id: number
          _payload_hash: string
          _telegram_user_id: number
          _update_id: number
        }
        Returns: Json
      }
      telegram_process_conversation_action_update: {
        Args: {
          _action: string
          _chat_type: string
          _lease_token: string
          _payload_hash: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _thread_id: string
          _update_id: number
        }
        Returns: {
          is_new: boolean
          result_code: string
        }[]
      }
      telegram_process_conversation_reply_update: {
        Args: {
          _chat_type: string
          _lease_token: string
          _payload_hash: string
          _reply_to_message_id: number
          _telegram_chat_id: number
          _telegram_user_id: number
          _text: string
          _update_id: number
        }
        Returns: {
          is_new: boolean
          result_code: string
        }[]
      }
      telegram_process_dispatch_group_update: {
        Args: {
          _chat_type: string
          _lease_token: string
          _payload_hash: string
          _proposed_status: string
          _reference: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: {
          expires_at: string
          is_new: boolean
          proposal_id: string
          result_code: string
        }[]
      }
      telegram_process_dispatch_review_action: {
        Args: {
          _action: string
          _chat_type: string
          _lease_token: string
          _payload_hash: string
          _proposal_id: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: {
          is_new: boolean
          result_code: string
        }[]
      }
      telegram_process_drop_load_action: {
        Args: {
          _action: string
          _chat_type: string
          _lease_token: string
          _payload_hash: string
          _proposal_id: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: {
          is_new: boolean
          load_id: string
          load_reference: string
          result_code: string
        }[]
      }
      telegram_process_drop_load_update: {
        Args: {
          _chat_type: string
          _explicit_command: boolean
          _lease_token: string
          _message_id: number
          _parsed: Json
          _payload_hash: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: {
          driver_name: string
          expires_at: string
          is_new: boolean
          parsed: Json
          proposal_id: string
          result_code: string
        }[]
      }
      telegram_process_lifecycle_update: {
        Args: {
          _action: string
          _caption?: string
          _document_id?: string
          _file_id?: string
          _file_unique_id?: string
          _kind?: string
          _lease_token: string
          _load_id?: string
          _message_id?: number
          _payload_hash: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
          _update_type: string
        }
        Returns: Json
      }
      telegram_process_menu_update: {
        Args: {
          _chat_type: string
          _lease_token: string
          _payload_hash: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: {
          is_new: boolean
          result_code: string
          workspaces: Json
        }[]
      }
      telegram_process_quick_post_action_update: {
        Args: {
          _action: string
          _chat_type: string
          _draft_id: string
          _lease_token: string
          _payload_hash: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: {
          draft_id: string
          is_new: boolean
          result_code: string
        }[]
      }
      telegram_process_quick_post_command_update: {
        Args: {
          _chat_type: string
          _lease_token: string
          _payload_hash: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: {
          draft_id: string
          is_new: boolean
          result_code: string
        }[]
      }
      telegram_process_quick_post_photo_update: {
        Args: {
          _chat_type: string
          _file_id: string
          _lease_token: string
          _payload_hash: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: Json
      }
      telegram_process_quick_post_source_update: {
        Args: {
          _chat_type: string
          _lease_token: string
          _payload_hash: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _text: string
          _update_id: number
        }
        Returns: {
          actor_user_id: string
          draft_id: string
          is_new: boolean
          payload: Json
          pending_field: string
          result_code: string
        }[]
      }
      telegram_process_recruiter_action_update: {
        Args: {
          _action: string
          _chat_type: string
          _lease_token: string
          _payload_hash: string
          _target_id: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: Json
      }
      telegram_process_recruiter_query_update: {
        Args: {
          _chat_type: string
          _intent: string
          _lease_token: string
          _message_body: string
          _name_query: string
          _payload_hash: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: Json
      }
      telegram_process_start_update: {
        Args: {
          _chat_type: string
          _lease_token: string
          _payload_hash: string
          _raw_token: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: {
          is_new: boolean
          result_code: string
        }[]
      }
      telegram_qa_claim_dispatch_review_delivery: {
        Args: Record<PropertyKey, never>
        Returns: {
          claim_token: string
          expires_at: string
          load_reference: string
          outbox_id: string
          proposal_id: string
          proposed_status: string
          telegram_chat_id: number
        }[]
      }
      telegram_qa_process_dispatch_group_update: {
        Args: {
          _chat_type: string
          _lease_token: string
          _payload_hash: string
          _proposed_status: string
          _reference: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: {
          expires_at: string
          is_new: boolean
          proposal_id: string
          result_code: string
        }[]
      }
      telegram_qa_process_dispatch_review_action: {
        Args: {
          _action: string
          _chat_type: string
          _lease_token: string
          _payload_hash: string
          _proposal_id: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: {
          is_new: boolean
          result_code: string
        }[]
      }
      telegram_quick_post_begin_essentials: {
        Args: { _draft_id: string; _field: string }
        Returns: Json
      }
      telegram_quick_post_review_snapshot: {
        Args: {
          _draft_id: string
          _telegram_chat_id: number
          _telegram_user_id: number
        }
        Returns: Json
      }
      telegram_reclaim_stale_notification_claims: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      telegram_record_ignored_update: {
        Args: {
          _lease_token: string
          _payload_hash: string
          _result_code: string
          _telegram_chat_id: number
          _telegram_user_id: number
          _update_id: number
        }
        Returns: {
          is_new: boolean
          result_code: string
        }[]
      }
      telegram_release_poll_lease: {
        Args: { _lease_token: string }
        Returns: boolean
      }
      telegram_resolve_account_role: {
        Args: { _telegram_user_id: number }
        Returns: string
      }
      telegram_resolve_recruiter_actor: {
        Args: { _telegram_user_id: number }
        Returns: {
          active_opportunity_count: number
          can_manage_opportunities: boolean
          recruiter_id: string
          role: string
          workspace_name: string
        }[]
      }
      telegram_revoke_dispatch_chat: {
        Args: { _telegram_chat_id: number; _telegram_user_id: number }
        Returns: boolean
      }
      telegram_user_can_receive_conversation_alert: {
        Args: { _thread_id: string; _user_id: string }
        Returns: boolean
      }
      update_agency_package: {
        Args: {
          _billing_frequency_display_text: string
          _description: string
          _id: string
          _included_services: Json
          _is_active: boolean
          _name: string
          _price_display_text: string
          _recommended_permissions: Json
          _sort_order: number
        }
        Returns: {
          agency_id: string
          billing_frequency_display_text: string | null
          created_at: string
          description: string | null
          id: string
          included_services: NonNullable<Json>
          is_active: boolean
          name: string
          price_display_text: string | null
          recommended_permissions: NonNullable<Json>
          sort_order: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "agency_service_packages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_agency_work_item: {
        Args: {
          _assigned_member_user_id: string
          _description: string
          _due_date: string
          _id: string
          _priority: Database["public"]["Enums"]["agency_work_item_priority"]
          _status: Database["public"]["Enums"]["agency_work_item_status"]
          _title: string
        }
        Returns: {
          agency_id: string
          assigned_member_user_id: string | null
          client_request_id: string | null
          completed_at: string | null
          created_at: string
          created_by_user_id: string
          description: string | null
          driver_user_id: string
          due_date: string | null
          id: string
          last_driver_response: string | null
          last_driver_response_at: string | null
          priority: Database["public"]["Enums"]["agency_work_item_priority"]
          status: Database["public"]["Enums"]["agency_work_item_status"]
          title: string
          type: Database["public"]["Enums"]["agency_work_item_type"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "agency_work_items"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_assistant_permissions: {
        Args: { _id: string; _permissions: Json }
        Returns: undefined
      }
      update_dispatcher_proof_settings: {
        Args: {
          _headline: string
          _is_public: boolean
          _recruiter_id: string
          _sections: Json
          _share_slug: string
          _show_dot_mc: boolean
          _show_location: boolean
        }
        Returns: Json
      }
      update_dispatcher_review_resolution: {
        Args: {
          _body?: string
          _is_anonymous?: boolean
          _mark_resolved?: boolean
          _rating?: number
          _review_id: string
        }
        Returns: Json
      }
      update_my_agency: {
        Args: {
          _contact_email: string
          _description: string
          _name: string
          _status: Database["public"]["Enums"]["agency_status"]
        }
        Returns: {
          contact_email: string | null
          created_at: string
          description: string | null
          id: string
          lifecycle_changed_at: string | null
          lifecycle_status: string
          name: string
          owner_user_id: string
          slug: string | null
          status: Database["public"]["Enums"]["agency_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "agency_profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_my_driver_report_card_settings: {
        Args: {
          _headline: string
          _is_public: boolean
          _sections: Json
          _share_slug: string
          _show_name: boolean
        }
        Returns: Json
      }
      update_my_review_resolution: {
        Args: {
          _body: string
          _company_rating?: number
          _mark_resolved?: boolean
          _rating: number
          _recruiter_rating?: number
          _review_id: string
        }
        Returns: Json
      }
      update_recruiter_application_status: {
        Args: {
          _application_id: string
          _recruiter_id: string
          _status: string
        }
        Returns: boolean
      }
      update_recruiter_proof_settings: {
        Args: {
          _headline: string
          _is_public: boolean
          _recruiter_id: string
          _sections: Json
          _share_slug: string
          _show_dot_mc: boolean
          _show_location: boolean
        }
        Returns: Json
      }
      update_recruiter_referral_status: {
        Args: { _recruiter_id: string; _referral_id: string; _status: string }
        Returns: boolean
      }
      upsert_fleet_asset: {
        Args: {
          _asset_type: string
          _assigned_driver_name: string
          _id: string
          _inspection_expiry: string
          _insurance_expiry: string
          _notes: string
          _recruiter_id: string
          _registration_expiry: string
          _status: string
          _unit_number: string
        }
        Returns: {
          asset_type: string
          assigned_driver_name: string | null
          created_at: string
          created_by: string | null
          id: string
          inspection_expiry: string | null
          insurance_expiry: string | null
          notes: string | null
          recruiter_id: string
          registration_expiry: string | null
          status: string
          unit_number: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "carrier_fleet_assets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      upsert_my_creator_referral_profile: {
        Args: {
          _bio?: string
          _disclosure_accepted?: boolean
          _display_name: string
          _handle: string
          _status?: string
        }
        Returns: Json
      }
      upsert_my_professional_profile: {
        Args: {
          p_availability?: string
          p_bio?: string
          p_contact_email?: string
          p_contact_phone?: string
          p_display_name: string
          p_professional_title?: string
          p_service_areas?: string[]
          p_services?: string[]
          p_share_contact_details?: boolean
          p_visibility?: string
          p_years_experience?: number
        }
        Returns: {
          availability: string
          bio: string | null
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          display_name: string
          professional_title: string | null
          service_areas: string[]
          services: string[]
          share_contact_details: boolean
          updated_at: string
          user_id: string
          visibility: string
          years_experience: number | null
        }
        SetofOptions: {
          from: "*"
          to: "professional_profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      upsert_recruiter_referral_settings_for_workspace: {
        Args: {
          _bonus_amount: number
          _bonus_terms: string
          _payment_trigger: string
          _recruiter_id: string
          _referral_bonus_enabled: boolean
          _waiting_period_days: number
        }
        Returns: Json
      }
      upsert_safety_driver_expiry: {
        Args: {
          _annual_review_expiry: string
          _cdl_expiry: string
          _driver_name: string
          _id: string
          _medical_expiry: string
          _recruiter_id: string
          _status: string
        }
        Returns: {
          annual_review_expiry: string | null
          cdl_expiry: string | null
          created_at: string
          created_by: string | null
          driver_name: string
          id: string
          medical_expiry: string | null
          recruiter_id: string
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "safety_driver_expiry"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      upsert_safety_incident: {
        Args: {
          _driver_name: string
          _follow_up_due: string
          _id: string
          _incident_date: string
          _incident_type: string
          _recruiter_id: string
          _status: string
          _summary: string
        }
        Returns: {
          created_at: string
          created_by: string | null
          driver_name: string
          follow_up_due: string | null
          id: string
          incident_date: string
          incident_type: string
          recruiter_id: string
          status: string
          summary: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "safety_incidents"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      user_has_blocking_messaging_restriction: {
        Args: { _user_id: string }
        Returns: boolean
      }
      user_has_recruiter_permission: {
        Args: {
          _permission: Database["public"]["Enums"]["recruiter_workspace_permission"]
          _recruiter_id: string
          _user: string
        }
        Returns: boolean
      }
      user_is_marketplace_blocked: {
        Args: { _scope: string; _user_id: string }
        Returns: boolean
      }
      verified_hire_started_at: {
        Args: { _application_id: string }
        Returns: string
      }
      withdraw_my_dispatcher_review: {
        Args: { _review_id: string }
        Returns: Json
      }
      withdraw_my_recruiter_review: {
        Args: { _review_id: string }
        Returns: Json
      }
      withdraw_opportunity_application: {
        Args: { application_id: string }
        Returns: undefined
      }
    }
    Enums: {
      agency_client_request_status:
        | "pending"
        | "approved"
        | "declined"
        | "cancelled"
        | "converted_to_client"
      agency_delegation_status:
        | "pending_driver_approval"
        | "approved"
        | "declined"
        | "revoked"
        | "expired"
      agency_member_role: "agency_owner" | "agency_admin" | "agency_member"
      agency_member_status: "pending" | "active" | "revoked"
      agency_status: "active" | "disabled"
      agency_work_item_priority: "low" | "normal" | "high"
      agency_work_item_status:
        | "open"
        | "in_progress"
        | "waiting_on_driver"
        | "completed"
        | "cancelled"
      agency_work_item_type:
        | "load_entry"
        | "expense_entry"
        | "fuel_entry"
        | "report_review"
        | "monthly_closeout"
        | "document_followup"
        | "other"
      agency_workspace_permission:
        | "packages_view"
        | "packages_manage"
        | "client_requests_view"
        | "client_requests_manage"
        | "clients_view"
        | "delegations_view"
        | "delegations_manage"
        | "work_items_view_all"
        | "work_items_manage"
        | "audit_view"
        | "team_view"
      assistant_status: "pending" | "active" | "revoked" | "expired"
      contract_status:
        | "uploaded"
        | "parsing"
        | "parsed"
        | "ai_reviewed"
        | "driver_reviewing"
        | "changes_requested"
        | "rejected"
        | "approved"
        | "signed"
        | "expired"
        | "archived"
      recruiter_member_role:
        | "recruiter_owner"
        | "recruiter_admin"
        | "recruiter_staff"
      recruiter_member_status: "pending" | "active" | "revoked"
      recruiter_workspace_permission:
        | "opportunities_view"
        | "opportunities_create"
        | "opportunities_edit"
        | "opportunities_change_status"
        | "opportunities_delete"
        | "applications_view"
        | "applications_manage_status"
        | "applications_request_contact"
        | "applications_manage_notes"
        | "contracts_view"
        | "contracts_manage"
        | "referrals_view"
        | "referrals_manage_status"
        | "referral_terms_manage"
        | "reports_view"
        | "reports_export"
        | "settlements_view"
        | "settlements_prepare"
        | "settlements_finalize"
        | "team_view"
        | "team_manage"
        | "loads_view"
        | "loads_dispatch"
        | "loads_update_status"
        | "conversations_view"
        | "conversations_reply"
      user_capability_status: "setup" | "active" | "suspended" | "revoked"
      user_capability_type: "driver" | "recruiter"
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
      agency_client_request_status: [
        "pending",
        "approved",
        "declined",
        "cancelled",
        "converted_to_client",
      ],
      agency_delegation_status: [
        "pending_driver_approval",
        "approved",
        "declined",
        "revoked",
        "expired",
      ],
      agency_member_role: ["agency_owner", "agency_admin", "agency_member"],
      agency_member_status: ["pending", "active", "revoked"],
      agency_status: ["active", "disabled"],
      agency_work_item_priority: ["low", "normal", "high"],
      agency_work_item_status: [
        "open",
        "in_progress",
        "waiting_on_driver",
        "completed",
        "cancelled",
      ],
      agency_work_item_type: [
        "load_entry",
        "expense_entry",
        "fuel_entry",
        "report_review",
        "monthly_closeout",
        "document_followup",
        "other",
      ],
      agency_workspace_permission: [
        "packages_view",
        "packages_manage",
        "client_requests_view",
        "client_requests_manage",
        "clients_view",
        "delegations_view",
        "delegations_manage",
        "work_items_view_all",
        "work_items_manage",
        "audit_view",
        "team_view",
      ],
      assistant_status: ["pending", "active", "revoked", "expired"],
      contract_status: [
        "uploaded",
        "parsing",
        "parsed",
        "ai_reviewed",
        "driver_reviewing",
        "changes_requested",
        "rejected",
        "approved",
        "signed",
        "expired",
        "archived",
      ],
      recruiter_member_role: [
        "recruiter_owner",
        "recruiter_admin",
        "recruiter_staff",
      ],
      recruiter_member_status: ["pending", "active", "revoked"],
      recruiter_workspace_permission: [
        "opportunities_view",
        "opportunities_create",
        "opportunities_edit",
        "opportunities_change_status",
        "opportunities_delete",
        "applications_view",
        "applications_manage_status",
        "applications_request_contact",
        "applications_manage_notes",
        "contracts_view",
        "contracts_manage",
        "referrals_view",
        "referrals_manage_status",
        "referral_terms_manage",
        "reports_view",
        "reports_export",
        "settlements_view",
        "settlements_prepare",
        "settlements_finalize",
        "team_view",
        "team_manage",
        "loads_view",
        "loads_dispatch",
        "loads_update_status",
        "conversations_view",
        "conversations_reply",
      ],
      user_capability_status: ["setup", "active", "suspended", "revoked"],
      user_capability_type: ["driver", "recruiter"],
    },
  },
} as const
