
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "agencies": {
                  Row: {
                    "address": string | null,"company_id": string,"created_at": string,"email": string | null,"id": string,"name": string,"notes": string | null,"phone": string | null,"updated_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"company_id": string,"created_at"?: string,"email"?: string | null,"id"?: string,"name": string,"notes"?: string | null,"phone"?: string | null,"updated_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"company_id"?: string,"created_at"?: string,"email"?: string | null,"id"?: string,"name"?: string,"notes"?: string | null,"phone"?: string | null,"updated_at"?: string,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "agencies_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"agreement_templates": {
                  Row: {
                    "body": string,"company_id": string,"created_at": string,"id": string,"is_active": boolean,"is_default": boolean,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"company_id": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"company_id"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "agreement_templates_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"agreements": {
                  Row: {
                    "agreement_template_id": string | null,"body_sha256": string,"company_id": string,"created_at": string,"id": string,"inspection_id": string,"rendered_body": string,"sent_at": string | null,"signed_at": string | null,"signed_pdf_path": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agreement_template_id"?: string | null,"body_sha256": string,"company_id": string,"created_at"?: string,"id"?: string,"inspection_id": string,"rendered_body": string,"sent_at"?: string | null,"signed_at"?: string | null,"signed_pdf_path"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "agreement_template_id"?: string | null,"body_sha256"?: string,"company_id"?: string,"created_at"?: string,"id"?: string,"inspection_id"?: string,"rendered_body"?: string,"sent_at"?: string | null,"signed_at"?: string | null,"signed_pdf_path"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "agreements_agreement_template_id_fkey"
      columns: ["agreement_template_id"]
isOneToOne: false
      referencedRelation: "agreement_templates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agreements_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agreements_inspection_id_fkey"
      columns: ["inspection_id"]
isOneToOne: false
      referencedRelation: "inspections"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_suggestions": {
                  Row: {
                    "capture_session_id": string | null,"company_id": string,"confidence": number | null,"created_at": string,"decided_at": string | null,"decision": string,"id": string,"inspection_id": string,"library_comment_id": string | null,"location": string | null,"media_ids": (string)[],"model": string | null,"reason": string | null,"report_item_id": string | null,"said": string | null,"severity": Database["public"]['Enums']["comment_severity"] | null,"suggested_body": string | null,"suggested_title": string | null,"updated_at": string,"voice_note_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "capture_session_id"?: string | null,"company_id": string,"confidence"?: number | null,"created_at"?: string,"decided_at"?: string | null,"decision"?: string,"id"?: string,"inspection_id": string,"library_comment_id"?: string | null,"location"?: string | null,"media_ids"?: (string)[],"model"?: string | null,"reason"?: string | null,"report_item_id"?: string | null,"said"?: string | null,"severity"?: Database["public"]['Enums']["comment_severity"] | null,"suggested_body"?: string | null,"suggested_title"?: string | null,"updated_at"?: string,"voice_note_id"?: string | null
                  }
                  Update: {
                    "capture_session_id"?: string | null,"company_id"?: string,"confidence"?: number | null,"created_at"?: string,"decided_at"?: string | null,"decision"?: string,"id"?: string,"inspection_id"?: string,"library_comment_id"?: string | null,"location"?: string | null,"media_ids"?: (string)[],"model"?: string | null,"reason"?: string | null,"report_item_id"?: string | null,"said"?: string | null,"severity"?: Database["public"]['Enums']["comment_severity"] | null,"suggested_body"?: string | null,"suggested_title"?: string | null,"updated_at"?: string,"voice_note_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_suggestions_capture_session_id_fkey"
      columns: ["capture_session_id"]
isOneToOne: false
      referencedRelation: "capture_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_suggestions_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_suggestions_inspection_id_fkey"
      columns: ["inspection_id"]
isOneToOne: false
      referencedRelation: "inspections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_suggestions_library_comment_id_fkey"
      columns: ["library_comment_id"]
isOneToOne: false
      referencedRelation: "comments_library"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_suggestions_report_item_id_fkey"
      columns: ["report_item_id"]
isOneToOne: false
      referencedRelation: "report_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_suggestions_voice_note_id_fkey"
      columns: ["voice_note_id"]
isOneToOne: false
      referencedRelation: "voice_notes"
      referencedColumns: ["id"]
    }
                  ]
                },"automations": {
                  Row: {
                    "company_id": string,"created_at": string,"id": string,"is_active": boolean,"message_template_id": string,"name": string,"offset_minutes": number,"recipients": (string)[],"trigger": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"message_template_id": string,"name": string,"offset_minutes"?: number,"recipients"?: (string)[],"trigger": string,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"message_template_id"?: string,"name"?: string,"offset_minutes"?: number,"recipients"?: (string)[],"trigger"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "automations_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "automations_message_template_id_fkey"
      columns: ["message_template_id"]
isOneToOne: false
      referencedRelation: "message_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"availability_rules": {
                  Row: {
                    "company_id": string,"created_at": string,"end_time": string,"id": string,"max_inspections": number | null,"member_id": string,"start_time": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"end_time": string,"id"?: string,"max_inspections"?: number | null,"member_id": string,"start_time": string,"weekday": number
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"end_time"?: string,"id"?: string,"max_inspections"?: number | null,"member_id"?: string,"start_time"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "availability_rules_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "availability_rules_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "company_members"
      referencedColumns: ["id"]
    }
                  ]
                },"capture_sessions": {
                  Row: {
                    "attempts": number,"company_id": string,"created_at": string,"created_by": string | null,"ended_at": string | null,"error": string | null,"findings": number | null,"id": string,"inspection_id": string,"mode": string,"started_at": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"company_id": string,"created_at"?: string,"created_by"?: string | null,"ended_at"?: string | null,"error"?: string | null,"findings"?: number | null,"id"?: string,"inspection_id": string,"mode": string,"started_at"?: string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"company_id"?: string,"created_at"?: string,"created_by"?: string | null,"ended_at"?: string | null,"error"?: string | null,"findings"?: number | null,"id"?: string,"inspection_id"?: string,"mode"?: string,"started_at"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "capture_sessions_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "capture_sessions_inspection_id_fkey"
      columns: ["inspection_id"]
isOneToOne: false
      referencedRelation: "inspections"
      referencedColumns: ["id"]
    }
                  ]
                },"comments_library": {
                  Row: {
                    "body": string,"company_id": string,"cost_high_cents": number | null,"cost_low_cents": number | null,"created_at": string,"id": string,"is_default": boolean,"severity": Database["public"]['Enums']["comment_severity"],"sort_order": number,"tags": (string)[],"template_item_id": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"company_id": string,"cost_high_cents"?: number | null,"cost_low_cents"?: number | null,"created_at"?: string,"id"?: string,"is_default"?: boolean,"severity"?: Database["public"]['Enums']["comment_severity"],"sort_order"?: number,"tags"?: (string)[],"template_item_id"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"company_id"?: string,"cost_high_cents"?: number | null,"cost_low_cents"?: number | null,"created_at"?: string,"id"?: string,"is_default"?: boolean,"severity"?: Database["public"]['Enums']["comment_severity"],"sort_order"?: number,"tags"?: (string)[],"template_item_id"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comments_library_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_library_template_item_id_fkey"
      columns: ["template_item_id"]
isOneToOne: false
      referencedRelation: "template_items"
      referencedColumns: ["id"]
    }
                  ]
                },"companies": {
                  Row: {
                    "address": string | null,"agent_report_access": boolean,"ai_matching": boolean,"booking_enabled": boolean,"booking_lead_hours": number,"booking_slot_minutes": number,"brand_color": string | null,"created_at": string,"default_buffer_minutes": number,"email": string | null,"id": string,"license_number": string | null,"logo_path": string | null,"name": string,"phone": string | null,"report_qa": boolean,"require_payment": boolean,"require_signed_agreement": boolean,"review_url": string | null,"service_zips": (string)[],"slug": string,"state_code": string | null,"stripe_account_id": string | null,"timezone": string,"updated_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"agent_report_access"?: boolean,"ai_matching"?: boolean,"booking_enabled"?: boolean,"booking_lead_hours"?: number,"booking_slot_minutes"?: number,"brand_color"?: string | null,"created_at"?: string,"default_buffer_minutes"?: number,"email"?: string | null,"id"?: string,"license_number"?: string | null,"logo_path"?: string | null,"name": string,"phone"?: string | null,"report_qa"?: boolean,"require_payment"?: boolean,"require_signed_agreement"?: boolean,"review_url"?: string | null,"service_zips"?: (string)[],"slug": string,"state_code"?: string | null,"stripe_account_id"?: string | null,"timezone"?: string,"updated_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"agent_report_access"?: boolean,"ai_matching"?: boolean,"booking_enabled"?: boolean,"booking_lead_hours"?: number,"booking_slot_minutes"?: number,"brand_color"?: string | null,"created_at"?: string,"default_buffer_minutes"?: number,"email"?: string | null,"id"?: string,"license_number"?: string | null,"logo_path"?: string | null,"name"?: string,"phone"?: string | null,"report_qa"?: boolean,"require_payment"?: boolean,"require_signed_agreement"?: boolean,"review_url"?: string | null,"service_zips"?: (string)[],"slug"?: string,"state_code"?: string | null,"stripe_account_id"?: string | null,"timezone"?: string,"updated_at"?: string,"website"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"company_members": {
                  Row: {
                    "calendar_token": string,"color": string,"company_id": string,"created_at": string,"display_name": string,"email": string | null,"id": string,"is_active": boolean,"license_number": string | null,"pay_type": string,"pay_value": number,"phone": string | null,"role": Database["public"]['Enums']["member_role"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "calendar_token"?: string,"color"?: string,"company_id": string,"created_at"?: string,"display_name": string,"email"?: string | null,"id"?: string,"is_active"?: boolean,"license_number"?: string | null,"pay_type"?: string,"pay_value"?: number,"phone"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "calendar_token"?: string,"color"?: string,"company_id"?: string,"created_at"?: string,"display_name"?: string,"email"?: string | null,"id"?: string,"is_active"?: boolean,"license_number"?: string | null,"pay_type"?: string,"pay_value"?: number,"phone"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_members_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"contacts": {
                  Row: {
                    "agency_id": string | null,"company_id": string,"created_at": string,"email": string | null,"email_opt_in": boolean,"first_name": string,"id": string,"last_name": string,"license_number": string | null,"notes": string | null,"phone": string | null,"portal_token": string | null,"referral_source": string | null,"sms_opt_in": boolean,"tags": (string)[],"type": Database["public"]['Enums']["contact_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agency_id"?: string | null,"company_id": string,"created_at"?: string,"email"?: string | null,"email_opt_in"?: boolean,"first_name"?: string,"id"?: string,"last_name"?: string,"license_number"?: string | null,"notes"?: string | null,"phone"?: string | null,"portal_token"?: string | null,"referral_source"?: string | null,"sms_opt_in"?: boolean,"tags"?: (string)[],"type"?: Database["public"]['Enums']["contact_type"],"updated_at"?: string
                  }
                  Update: {
                    "agency_id"?: string | null,"company_id"?: string,"created_at"?: string,"email"?: string | null,"email_opt_in"?: boolean,"first_name"?: string,"id"?: string,"last_name"?: string,"license_number"?: string | null,"notes"?: string | null,"phone"?: string | null,"portal_token"?: string | null,"referral_source"?: string | null,"sms_opt_in"?: boolean,"tags"?: (string)[],"type"?: Database["public"]['Enums']["contact_type"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contacts_agency_id_fkey"
      columns: ["agency_id"]
isOneToOne: false
      referencedRelation: "agencies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contacts_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "actor_label": string | null,"actor_user_id": string | null,"company_id": string,"created_at": string,"data": NonNullable<Json>,"id": string,"inspection_id": string | null,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_label"?: string | null,"actor_user_id"?: string | null,"company_id": string,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"inspection_id"?: string | null,"type": string
                  }
                  Update: {
                    "actor_label"?: string | null,"actor_user_id"?: string | null,"company_id"?: string,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"inspection_id"?: string | null,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_inspection_id_fkey"
      columns: ["inspection_id"]
isOneToOne: false
      referencedRelation: "inspections"
      referencedColumns: ["id"]
    }
                  ]
                },"inspection_contacts": {
                  Row: {
                    "company_id": string,"contact_id": string,"created_at": string,"id": string,"inspection_id": string,"role": Database["public"]['Enums']["inspection_contact_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"contact_id": string,"created_at"?: string,"id"?: string,"inspection_id": string,"role": Database["public"]['Enums']["inspection_contact_role"]
                  }
                  Update: {
                    "company_id"?: string,"contact_id"?: string,"created_at"?: string,"id"?: string,"inspection_id"?: string,"role"?: Database["public"]['Enums']["inspection_contact_role"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "inspection_contacts_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspection_contacts_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspection_contacts_inspection_id_fkey"
      columns: ["inspection_id"]
isOneToOne: false
      referencedRelation: "inspections"
      referencedColumns: ["id"]
    }
                  ]
                },"inspection_inspectors": {
                  Row: {
                    "company_id": string,"created_at": string,"id": string,"inspection_id": string,"is_lead": boolean,"member_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"id"?: string,"inspection_id": string,"is_lead"?: boolean,"member_id": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"id"?: string,"inspection_id"?: string,"is_lead"?: boolean,"member_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inspection_inspectors_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspection_inspectors_inspection_id_fkey"
      columns: ["inspection_id"]
isOneToOne: false
      referencedRelation: "inspections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspection_inspectors_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "company_members"
      referencedColumns: ["id"]
    }
                  ]
                },"inspection_services": {
                  Row: {
                    "company_id": string,"created_at": string,"duration_minutes": number,"id": string,"inspection_id": string,"name": string,"price_cents": number,"service_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"duration_minutes"?: number,"id"?: string,"inspection_id": string,"name": string,"price_cents"?: number,"service_id"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"duration_minutes"?: number,"id"?: string,"inspection_id"?: string,"name"?: string,"price_cents"?: number,"service_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "inspection_services_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspection_services_inspection_id_fkey"
      columns: ["inspection_id"]
isOneToOne: false
      referencedRelation: "inspections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspection_services_service_id_fkey"
      columns: ["service_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id"]
    }
                  ]
                },"inspections": {
                  Row: {
                    "access_notes": string | null,"cancel_reason": string | null,"cancelled_at": string | null,"company_id": string,"created_at": string,"created_by": string | null,"discount_cents": number,"id": string,"internal_notes": string | null,"number": number,"promo_code": string | null,"property_id": string,"public_token": string,"published_at": string | null,"reinspection_of": string | null,"scheduled_end": string | null,"scheduled_start": string | null,"source": Database["public"]['Enums']["booking_source"],"status": Database["public"]['Enums']["inspection_status"],"subtotal_cents": number,"total_cents": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_notes"?: string | null,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"company_id": string,"created_at"?: string,"created_by"?: string | null,"discount_cents"?: number,"id"?: string,"internal_notes"?: string | null,"number"?: number,"promo_code"?: string | null,"property_id": string,"public_token"?: string,"published_at"?: string | null,"reinspection_of"?: string | null,"scheduled_end"?: string | null,"scheduled_start"?: string | null,"source"?: Database["public"]['Enums']["booking_source"],"status"?: Database["public"]['Enums']["inspection_status"],"subtotal_cents"?: number,"total_cents"?: never,"updated_at"?: string
                  }
                  Update: {
                    "access_notes"?: string | null,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"company_id"?: string,"created_at"?: string,"created_by"?: string | null,"discount_cents"?: number,"id"?: string,"internal_notes"?: string | null,"number"?: number,"promo_code"?: string | null,"property_id"?: string,"public_token"?: string,"published_at"?: string | null,"reinspection_of"?: string | null,"scheduled_end"?: string | null,"scheduled_start"?: string | null,"source"?: Database["public"]['Enums']["booking_source"],"status"?: Database["public"]['Enums']["inspection_status"],"subtotal_cents"?: number,"total_cents"?: never,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inspections_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspections_property_id_fkey"
      columns: ["property_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inspections_reinspection_of_fkey"
      columns: ["reinspection_of"]
isOneToOne: false
      referencedRelation: "inspections"
      referencedColumns: ["id"]
    }
                  ]
                },"invoice_lines": {
                  Row: {
                    "amount_cents": number | null,"company_id": string,"description": string,"id": string,"invoice_id": string,"quantity": number,"sort_order": number,"unit_price_cents": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents"?: never,"company_id": string,"description": string,"id"?: string,"invoice_id": string,"quantity"?: number,"sort_order"?: number,"unit_price_cents"?: number
                  }
                  Update: {
                    "amount_cents"?: never,"company_id"?: string,"description"?: string,"id"?: string,"invoice_id"?: string,"quantity"?: number,"sort_order"?: number,"unit_price_cents"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoice_lines_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_lines_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    }
                  ]
                },"invoices": {
                  Row: {
                    "amount_paid_cents": number,"company_id": string,"created_at": string,"discount_cents": number,"due_at": string | null,"id": string,"inspection_id": string | null,"number": number,"refunded_cents": number,"status": Database["public"]['Enums']["invoice_status"],"stripe_checkout_session_id": string | null,"stripe_payment_intent_id": string | null,"subtotal_cents": number,"tax_cents": number,"total_cents": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paid_cents"?: number,"company_id": string,"created_at"?: string,"discount_cents"?: number,"due_at"?: string | null,"id"?: string,"inspection_id"?: string | null,"number"?: number,"refunded_cents"?: number,"status"?: Database["public"]['Enums']["invoice_status"],"stripe_checkout_session_id"?: string | null,"stripe_payment_intent_id"?: string | null,"subtotal_cents"?: number,"tax_cents"?: number,"total_cents"?: number,"updated_at"?: string
                  }
                  Update: {
                    "amount_paid_cents"?: number,"company_id"?: string,"created_at"?: string,"discount_cents"?: number,"due_at"?: string | null,"id"?: string,"inspection_id"?: string | null,"number"?: number,"refunded_cents"?: number,"status"?: Database["public"]['Enums']["invoice_status"],"stripe_checkout_session_id"?: string | null,"stripe_payment_intent_id"?: string | null,"subtotal_cents"?: number,"tax_cents"?: number,"total_cents"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_inspection_id_fkey"
      columns: ["inspection_id"]
isOneToOne: false
      referencedRelation: "inspections"
      referencedColumns: ["id"]
    }
                  ]
                },"item_comments": {
                  Row: {
                    "body": string,"company_id": string,"cost_high_cents": number | null,"cost_low_cents": number | null,"created_at": string,"id": string,"in_summary": boolean,"library_comment_id": string | null,"location": string | null,"report_id": string,"report_item_id": string,"severity": Database["public"]['Enums']["comment_severity"],"sort_order": number,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"company_id": string,"cost_high_cents"?: number | null,"cost_low_cents"?: number | null,"created_at"?: string,"id"?: string,"in_summary"?: boolean,"library_comment_id"?: string | null,"location"?: string | null,"report_id": string,"report_item_id": string,"severity"?: Database["public"]['Enums']["comment_severity"],"sort_order"?: number,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"company_id"?: string,"cost_high_cents"?: number | null,"cost_low_cents"?: number | null,"created_at"?: string,"id"?: string,"in_summary"?: boolean,"library_comment_id"?: string | null,"location"?: string | null,"report_id"?: string,"report_item_id"?: string,"severity"?: Database["public"]['Enums']["comment_severity"],"sort_order"?: number,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_comments_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_comments_library_comment_id_fkey"
      columns: ["library_comment_id"]
isOneToOne: false
      referencedRelation: "comments_library"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_comments_report_id_fkey"
      columns: ["report_id"]
isOneToOne: false
      referencedRelation: "reports"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "item_comments_report_item_id_fkey"
      columns: ["report_item_id"]
isOneToOne: false
      referencedRelation: "report_items"
      referencedColumns: ["id"]
    }
                  ]
                },"media": {
                  Row: {
                    "annotations": Json | null,"caption": string | null,"company_id": string,"created_at": string,"created_by": string | null,"device_path": string | null,"duration_ms": number | null,"height": number | null,"id": string,"inspection_id": string,"item_comment_id": string | null,"kind": Database["public"]['Enums']["media_kind"],"report_item_id": string | null,"sort_order": number,"storage_path": string | null,"taken_at": string | null,"updated_at": string,"upload_state": Database["public"]['Enums']["upload_state"],"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "annotations"?: Json | null,"caption"?: string | null,"company_id": string,"created_at"?: string,"created_by"?: string | null,"device_path"?: string | null,"duration_ms"?: number | null,"height"?: number | null,"id"?: string,"inspection_id": string,"item_comment_id"?: string | null,"kind"?: Database["public"]['Enums']["media_kind"],"report_item_id"?: string | null,"sort_order"?: number,"storage_path"?: string | null,"taken_at"?: string | null,"updated_at"?: string,"upload_state"?: Database["public"]['Enums']["upload_state"],"width"?: number | null
                  }
                  Update: {
                    "annotations"?: Json | null,"caption"?: string | null,"company_id"?: string,"created_at"?: string,"created_by"?: string | null,"device_path"?: string | null,"duration_ms"?: number | null,"height"?: number | null,"id"?: string,"inspection_id"?: string,"item_comment_id"?: string | null,"kind"?: Database["public"]['Enums']["media_kind"],"report_item_id"?: string | null,"sort_order"?: number,"storage_path"?: string | null,"taken_at"?: string | null,"updated_at"?: string,"upload_state"?: Database["public"]['Enums']["upload_state"],"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "media_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "media_inspection_id_fkey"
      columns: ["inspection_id"]
isOneToOne: false
      referencedRelation: "inspections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "media_item_comment_id_fkey"
      columns: ["item_comment_id"]
isOneToOne: false
      referencedRelation: "item_comments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "media_report_item_id_fkey"
      columns: ["report_item_id"]
isOneToOne: false
      referencedRelation: "report_items"
      referencedColumns: ["id"]
    }
                  ]
                },"message_templates": {
                  Row: {
                    "body": string,"channel": Database["public"]['Enums']["message_channel"],"company_id": string,"created_at": string,"id": string,"name": string,"subject": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"channel"?: Database["public"]['Enums']["message_channel"],"company_id": string,"created_at"?: string,"id"?: string,"name": string,"subject"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"channel"?: Database["public"]['Enums']["message_channel"],"company_id"?: string,"created_at"?: string,"id"?: string,"name"?: string,"subject"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "message_templates_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "automation_id": string | null,"body": string,"channel": Database["public"]['Enums']["message_channel"],"company_id": string,"contact_id": string | null,"created_at": string,"direction": string,"error": string | null,"from_address": string | null,"id": string,"inspection_id": string | null,"occurrence": string,"provider_id": string | null,"read_at": string | null,"send_at": string,"sent_at": string | null,"sent_by": string | null,"status": Database["public"]['Enums']["message_status"],"subject": string | null,"to_address": string
                  }
                  ComputedFields: never
                  Insert: {
                    "automation_id"?: string | null,"body": string,"channel": Database["public"]['Enums']["message_channel"],"company_id": string,"contact_id"?: string | null,"created_at"?: string,"direction"?: string,"error"?: string | null,"from_address"?: string | null,"id"?: string,"inspection_id"?: string | null,"occurrence"?: string,"provider_id"?: string | null,"read_at"?: string | null,"send_at"?: string,"sent_at"?: string | null,"sent_by"?: string | null,"status"?: Database["public"]['Enums']["message_status"],"subject"?: string | null,"to_address": string
                  }
                  Update: {
                    "automation_id"?: string | null,"body"?: string,"channel"?: Database["public"]['Enums']["message_channel"],"company_id"?: string,"contact_id"?: string | null,"created_at"?: string,"direction"?: string,"error"?: string | null,"from_address"?: string | null,"id"?: string,"inspection_id"?: string | null,"occurrence"?: string,"provider_id"?: string | null,"read_at"?: string | null,"send_at"?: string,"sent_at"?: string | null,"sent_by"?: string | null,"status"?: Database["public"]['Enums']["message_status"],"subject"?: string | null,"to_address"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_automation_id_fkey"
      columns: ["automation_id"]
isOneToOne: false
      referencedRelation: "automations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_inspection_id_fkey"
      columns: ["inspection_id"]
isOneToOne: false
      referencedRelation: "inspections"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_cents": number,"company_id": string,"created_at": string,"id": string,"invoice_id": string,"method": string,"notes": string | null,"received_at": string,"refund_of": string | null,"stripe_charge_id": string | null,"stripe_payment_intent_id": string | null,"stripe_refund_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"company_id": string,"created_at"?: string,"id"?: string,"invoice_id": string,"method"?: string,"notes"?: string | null,"received_at"?: string,"refund_of"?: string | null,"stripe_charge_id"?: string | null,"stripe_payment_intent_id"?: string | null,"stripe_refund_id"?: string | null
                  }
                  Update: {
                    "amount_cents"?: number,"company_id"?: string,"created_at"?: string,"id"?: string,"invoice_id"?: string,"method"?: string,"notes"?: string | null,"received_at"?: string,"refund_of"?: string | null,"stripe_charge_id"?: string | null,"stripe_payment_intent_id"?: string | null,"stripe_refund_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_refund_of_fkey"
      columns: ["refund_of"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"pricing_rules": {
                  Row: {
                    "adjust_cents": number,"adjust_minutes": number,"adjust_type": string,"company_id": string,"created_at": string,"field": string,"id": string,"name": string,"operator": string,"service_id": string | null,"sort_order": number,"unit_size": number | null,"updated_at": string,"value_num": number | null,"value_num2": number | null,"value_text": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "adjust_cents"?: number,"adjust_minutes"?: number,"adjust_type"?: string,"company_id": string,"created_at"?: string,"field": string,"id"?: string,"name": string,"operator": string,"service_id"?: string | null,"sort_order"?: number,"unit_size"?: number | null,"updated_at"?: string,"value_num"?: number | null,"value_num2"?: number | null,"value_text"?: string | null
                  }
                  Update: {
                    "adjust_cents"?: number,"adjust_minutes"?: number,"adjust_type"?: string,"company_id"?: string,"created_at"?: string,"field"?: string,"id"?: string,"name"?: string,"operator"?: string,"service_id"?: string | null,"sort_order"?: number,"unit_size"?: number | null,"updated_at"?: string,"value_num"?: number | null,"value_num2"?: number | null,"value_text"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pricing_rules_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pricing_rules_service_id_fkey"
      columns: ["service_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id"]
    }
                  ]
                },"promo_codes": {
                  Row: {
                    "code": string,"company_id": string,"created_at": string,"expires_on": string | null,"id": string,"is_active": boolean,"kind": string,"max_uses": number | null,"updated_at": string,"uses": number,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"company_id": string,"created_at"?: string,"expires_on"?: string | null,"id"?: string,"is_active"?: boolean,"kind": string,"max_uses"?: number | null,"updated_at"?: string,"uses"?: number,"value": number
                  }
                  Update: {
                    "code"?: string,"company_id"?: string,"created_at"?: string,"expires_on"?: string | null,"id"?: string,"is_active"?: boolean,"kind"?: string,"max_uses"?: number | null,"updated_at"?: string,"uses"?: number,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "promo_codes_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"properties": {
                  Row: {
                    "bathrooms": number | null,"bedrooms": number | null,"city": string,"company_id": string,"county": string | null,"created_at": string,"foundation": Database["public"]['Enums']["foundation_type"] | null,"id": string,"latitude": number | null,"longitude": number | null,"mls_number": string | null,"notes": string | null,"occupied": boolean | null,"postal_code": string,"square_feet": number | null,"state_code": string,"street": string,"unit": string | null,"updated_at": string,"year_built": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bathrooms"?: number | null,"bedrooms"?: number | null,"city"?: string,"company_id": string,"county"?: string | null,"created_at"?: string,"foundation"?: Database["public"]['Enums']["foundation_type"] | null,"id"?: string,"latitude"?: number | null,"longitude"?: number | null,"mls_number"?: string | null,"notes"?: string | null,"occupied"?: boolean | null,"postal_code"?: string,"square_feet"?: number | null,"state_code"?: string,"street": string,"unit"?: string | null,"updated_at"?: string,"year_built"?: number | null
                  }
                  Update: {
                    "bathrooms"?: number | null,"bedrooms"?: number | null,"city"?: string,"company_id"?: string,"county"?: string | null,"created_at"?: string,"foundation"?: Database["public"]['Enums']["foundation_type"] | null,"id"?: string,"latitude"?: number | null,"longitude"?: number | null,"mls_number"?: string | null,"notes"?: string | null,"occupied"?: boolean | null,"postal_code"?: string,"square_feet"?: number | null,"state_code"?: string,"street"?: string,"unit"?: string | null,"updated_at"?: string,"year_built"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "properties_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"repair_requests": {
                  Row: {
                    "company_id": string,"created_at": string,"id": string,"inspection_id": string,"items": NonNullable<Json>,"notes": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"id"?: string,"inspection_id": string,"items"?: NonNullable<Json>,"notes"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"id"?: string,"inspection_id"?: string,"items"?: NonNullable<Json>,"notes"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "repair_requests_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "repair_requests_inspection_id_fkey"
      columns: ["inspection_id"]
isOneToOne: true
      referencedRelation: "inspections"
      referencedColumns: ["id"]
    }
                  ]
                },"report_attachments": {
                  Row: {
                    "company_id": string,"content_type": string | null,"created_at": string,"created_by": string | null,"id": string,"inspection_id": string,"name": string,"size_bytes": number | null,"storage_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"content_type"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"inspection_id": string,"name": string,"size_bytes"?: number | null,"storage_path": string
                  }
                  Update: {
                    "company_id"?: string,"content_type"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"inspection_id"?: string,"name"?: string,"size_bytes"?: number | null,"storage_path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "report_attachments_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "report_attachments_inspection_id_fkey"
      columns: ["inspection_id"]
isOneToOne: false
      referencedRelation: "inspections"
      referencedColumns: ["id"]
    }
                  ]
                },"report_items": {
                  Row: {
                    "company_id": string,"created_at": string,"id": string,"info_values": NonNullable<Json>,"name": string,"notes": string | null,"rating": Database["public"]['Enums']["rating"] | null,"reference": string | null,"reinspect_comment_id": string | null,"reinspect_status": string | null,"report_id": string,"section_id": string,"sort_order": number,"template_item_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"id"?: string,"info_values"?: NonNullable<Json>,"name": string,"notes"?: string | null,"rating"?: Database["public"]['Enums']["rating"] | null,"reference"?: string | null,"reinspect_comment_id"?: string | null,"reinspect_status"?: string | null,"report_id": string,"section_id": string,"sort_order"?: number,"template_item_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"id"?: string,"info_values"?: NonNullable<Json>,"name"?: string,"notes"?: string | null,"rating"?: Database["public"]['Enums']["rating"] | null,"reference"?: string | null,"reinspect_comment_id"?: string | null,"reinspect_status"?: string | null,"report_id"?: string,"section_id"?: string,"sort_order"?: number,"template_item_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "report_items_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "report_items_reinspect_comment_id_fkey"
      columns: ["reinspect_comment_id"]
isOneToOne: false
      referencedRelation: "item_comments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "report_items_report_id_fkey"
      columns: ["report_id"]
isOneToOne: false
      referencedRelation: "reports"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "report_items_section_id_fkey"
      columns: ["section_id"]
isOneToOne: false
      referencedRelation: "report_sections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "report_items_template_item_id_fkey"
      columns: ["template_item_id"]
isOneToOne: false
      referencedRelation: "template_items"
      referencedColumns: ["id"]
    }
                  ]
                },"report_questions": {
                  Row: {
                    "answer": string | null,"answerable": boolean | null,"asked_by": string,"company_id": string,"created_at": string,"id": string,"inspection_id": string,"item_ids": (string)[],"question": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer"?: string | null,"answerable"?: boolean | null,"asked_by"?: string,"company_id": string,"created_at"?: string,"id"?: string,"inspection_id": string,"item_ids"?: (string)[],"question": string
                  }
                  Update: {
                    "answer"?: string | null,"answerable"?: boolean | null,"asked_by"?: string,"company_id"?: string,"created_at"?: string,"id"?: string,"inspection_id"?: string,"item_ids"?: (string)[],"question"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "report_questions_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "report_questions_inspection_id_fkey"
      columns: ["inspection_id"]
isOneToOne: false
      referencedRelation: "inspections"
      referencedColumns: ["id"]
    }
                  ]
                },"report_sections": {
                  Row: {
                    "company_id": string,"created_at": string,"description": string | null,"id": string,"name": string,"report_id": string,"sort_order": number,"template_section_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"description"?: string | null,"id"?: string,"name": string,"report_id": string,"sort_order"?: number,"template_section_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"name"?: string,"report_id"?: string,"sort_order"?: number,"template_section_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "report_sections_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "report_sections_report_id_fkey"
      columns: ["report_id"]
isOneToOne: false
      referencedRelation: "reports"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "report_sections_template_section_id_fkey"
      columns: ["template_section_id"]
isOneToOne: false
      referencedRelation: "template_sections"
      referencedColumns: ["id"]
    }
                  ]
                },"reports": {
                  Row: {
                    "company_id": string,"created_at": string,"id": string,"inspection_id": string,"pdf_path": string | null,"people_present": string | null,"published_at": string | null,"summary_note": string | null,"temperature_f": number | null,"template_id": string | null,"template_version": number | null,"title": string,"updated_at": string,"version": number,"weather": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"id"?: string,"inspection_id": string,"pdf_path"?: string | null,"people_present"?: string | null,"published_at"?: string | null,"summary_note"?: string | null,"temperature_f"?: number | null,"template_id"?: string | null,"template_version"?: number | null,"title"?: string,"updated_at"?: string,"version"?: number,"weather"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"id"?: string,"inspection_id"?: string,"pdf_path"?: string | null,"people_present"?: string | null,"published_at"?: string | null,"summary_note"?: string | null,"temperature_f"?: number | null,"template_id"?: string | null,"template_version"?: number | null,"title"?: string,"updated_at"?: string,"version"?: number,"weather"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_inspection_id_fkey"
      columns: ["inspection_id"]
isOneToOne: true
      referencedRelation: "inspections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "templates"
      referencedColumns: ["id"]
    }
                  ]
                },"services": {
                  Row: {
                    "base_price_cents": number,"company_id": string,"created_at": string,"description": string | null,"duration_minutes": number,"id": string,"is_active": boolean,"kind": Database["public"]['Enums']["service_kind"],"name": string,"show_online": boolean,"sort_order": number,"template_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_price_cents"?: number,"company_id": string,"created_at"?: string,"description"?: string | null,"duration_minutes"?: number,"id"?: string,"is_active"?: boolean,"kind"?: Database["public"]['Enums']["service_kind"],"name": string,"show_online"?: boolean,"sort_order"?: number,"template_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "base_price_cents"?: number,"company_id"?: string,"created_at"?: string,"description"?: string | null,"duration_minutes"?: number,"id"?: string,"is_active"?: boolean,"kind"?: Database["public"]['Enums']["service_kind"],"name"?: string,"show_online"?: boolean,"sort_order"?: number,"template_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "services_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "services_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "templates"
      referencedColumns: ["id"]
    }
                  ]
                },"signatures": {
                  Row: {
                    "agreement_id": string,"body_sha256": string,"company_id": string,"contact_id": string | null,"id": string,"ip_address": unknown,"signature_image": string | null,"signed_at": string,"signer_email": string | null,"signer_name": string,"typed_signature": string | null,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agreement_id": string,"body_sha256": string,"company_id": string,"contact_id"?: string | null,"id"?: string,"ip_address"?: unknown,"signature_image"?: string | null,"signed_at"?: string,"signer_email"?: string | null,"signer_name": string,"typed_signature"?: string | null,"user_agent"?: string | null
                  }
                  Update: {
                    "agreement_id"?: string,"body_sha256"?: string,"company_id"?: string,"contact_id"?: string | null,"id"?: string,"ip_address"?: unknown,"signature_image"?: string | null,"signed_at"?: string,"signer_email"?: string | null,"signer_name"?: string,"typed_signature"?: string | null,"user_agent"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "signatures_agreement_id_fkey"
      columns: ["agreement_id"]
isOneToOne: false
      referencedRelation: "agreements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "signatures_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "signatures_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id"]
    }
                  ]
                },"template_items": {
                  Row: {
                    "company_id": string,"created_at": string,"id": string,"info_fields": NonNullable<Json>,"name": string,"required": boolean,"section_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"id"?: string,"info_fields"?: NonNullable<Json>,"name": string,"required"?: boolean,"section_id": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"id"?: string,"info_fields"?: NonNullable<Json>,"name"?: string,"required"?: boolean,"section_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "template_items_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "template_items_section_id_fkey"
      columns: ["section_id"]
isOneToOne: false
      referencedRelation: "template_sections"
      referencedColumns: ["id"]
    }
                  ]
                },"template_sections": {
                  Row: {
                    "company_id": string,"created_at": string,"description": string | null,"id": string,"name": string,"sort_order": number,"template_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"description"?: string | null,"id"?: string,"name": string,"sort_order"?: number,"template_id": string,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"name"?: string,"sort_order"?: number,"template_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "template_sections_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "template_sections_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "templates"
      referencedColumns: ["id"]
    }
                  ]
                },"templates": {
                  Row: {
                    "company_id": string,"created_at": string,"description": string | null,"id": string,"is_active": boolean,"name": string,"standard": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"standard"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"standard"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "templates_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"time_off": {
                  Row: {
                    "company_id": string,"created_at": string,"ends_at": string,"id": string,"member_id": string,"reason": string | null,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"ends_at": string,"id"?: string,"member_id": string,"reason"?: string | null,"starts_at": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"ends_at"?: string,"id"?: string,"member_id"?: string,"reason"?: string | null,"starts_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "time_off_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "time_off_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "company_members"
      referencedColumns: ["id"]
    }
                  ]
                },"voice_notes": {
                  Row: {
                    "attempts": number,"capture_session_id": string | null,"company_id": string,"created_at": string,"created_by": string | null,"duration_ms": number | null,"error": string | null,"id": string,"inspection_id": string,"media_id": string | null,"photo_id": string | null,"report_item_id": string | null,"source": string,"started_at": string | null,"status": string,"transcript": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"capture_session_id"?: string | null,"company_id": string,"created_at"?: string,"created_by"?: string | null,"duration_ms"?: number | null,"error"?: string | null,"id"?: string,"inspection_id": string,"media_id"?: string | null,"photo_id"?: string | null,"report_item_id"?: string | null,"source"?: string,"started_at"?: string | null,"status"?: string,"transcript"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"capture_session_id"?: string | null,"company_id"?: string,"created_at"?: string,"created_by"?: string | null,"duration_ms"?: number | null,"error"?: string | null,"id"?: string,"inspection_id"?: string,"media_id"?: string | null,"photo_id"?: string | null,"report_item_id"?: string | null,"source"?: string,"started_at"?: string | null,"status"?: string,"transcript"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "voice_notes_capture_session_id_fkey"
      columns: ["capture_session_id"]
isOneToOne: false
      referencedRelation: "capture_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "voice_notes_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "voice_notes_inspection_id_fkey"
      columns: ["inspection_id"]
isOneToOne: false
      referencedRelation: "inspections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "voice_notes_media_id_fkey"
      columns: ["media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "voice_notes_photo_id_fkey"
      columns: ["photo_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "voice_notes_report_item_id_fkey"
      columns: ["report_item_id"]
isOneToOne: false
      referencedRelation: "report_items"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "can_see_inspection":
{ Args: { "iid": string }; Returns: boolean
                           },
"can_see_report":
{ Args: { "rid": string }; Returns: boolean
                           },
"create_company":
{ Args: { "p_display_name": string,"p_name": string,"p_slug": string }; Returns: string
                           },
"has_role":
{ Args: { "cid": string,"roles": (Database["public"]['Enums']["member_role"])[] }; Returns: boolean
                           },
"inspection_company":
{ Args: { "iid": string }; Returns: string
                           },
"inspection_release_status":
{ Args: { "iid": string }; Returns: {
              "agreement_signed": boolean,"is_published": boolean,"paid": boolean,"releasable": boolean
            }[]
                           },
"is_assigned":
{ Args: { "iid": string }; Returns: boolean
                           },
"is_member":
{ Args: { "cid": string }; Returns: boolean
                           },
"my_member_id":
{ Args: { "cid": string }; Returns: string
                           },
"publish_report":
{ Args: { "p_report_id": string }; Returns: number
                           },
"redeem_promo":
{ Args: { "p_code": string,"p_company": string }; Returns: boolean
                           },
"report_company":
{ Args: { "rid": string }; Returns: string
                           },
"start_reinspection_report":
{ Args: { "p_inspection_id": string }; Returns: string
                           },
"start_report":
{ Args: { "p_inspection_id": string,"p_template_id"?: string }; Returns: string
                           }
          }
          Enums: {
            "booking_source": "office"|"online"|"agent"|"phone"|"import","comment_severity": "info"|"maintenance"|"recommendation"|"deficiency"|"safety","contact_type": "client"|"agent"|"attorney"|"lender"|"other","foundation_type": "basement"|"crawlspace"|"slab"|"other","inspection_contact_role": "client"|"buyer_agent"|"listing_agent"|"attorney"|"other","inspection_status": "requested"|"confirmed"|"in_progress"|"completed"|"published"|"cancelled","invoice_status": "draft"|"open"|"paid"|"void"|"refunded","media_kind": "photo"|"video"|"audio"|"document","member_role": "owner"|"office"|"inspector","message_channel": "email"|"sms","message_status": "queued"|"sent"|"delivered"|"failed"|"cancelled"|"received","rating": "inspected"|"not_inspected"|"not_present"|"deficient"|"maintenance"|"safety","service_kind": "service"|"add_on","upload_state": "pending"|"uploading"|"uploaded"|"failed"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "booking_source": ["office", "online", "agent", "phone", "import"],"comment_severity": ["info", "maintenance", "recommendation", "deficiency", "safety"],"contact_type": ["client", "agent", "attorney", "lender", "other"],"foundation_type": ["basement", "crawlspace", "slab", "other"],"inspection_contact_role": ["client", "buyer_agent", "listing_agent", "attorney", "other"],"inspection_status": ["requested", "confirmed", "in_progress", "completed", "published", "cancelled"],"invoice_status": ["draft", "open", "paid", "void", "refunded"],"media_kind": ["photo", "video", "audio", "document"],"member_role": ["owner", "office", "inspector"],"message_channel": ["email", "sms"],"message_status": ["queued", "sent", "delivered", "failed", "cancelled", "received"],"rating": ["inspected", "not_inspected", "not_present", "deficient", "maintenance", "safety"],"service_kind": ["service", "add_on"],"upload_state": ["pending", "uploading", "uploaded", "failed"]
          }
        }
} as const
