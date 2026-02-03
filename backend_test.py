#!/usr/bin/env python3
"""
Backend API Testing for Grudge Pickleball App - FCM Integration Focus
Tests Firebase Cloud Messaging (FCM) integration and related endpoints
"""

import requests
import json
import sys
from datetime import datetime, timezone
import uuid

# Get backend URL from frontend .env
BACKEND_URL = "https://grudge-deploy-fix.preview.emergentagent.com/api"

class FCMTester:
    def __init__(self):
        self.session = requests.Session()
        self.user_tokens = {}
        self.test_data = {}
        
    def log(self, message, level="INFO"):
        timestamp = datetime.now().strftime("%H:%M:%S")
        print(f"[{timestamp}] {level}: {message}")
        
    def test_fcm_status(self):
        """Test 1: FCM Status Endpoint"""
        self.log("=== Testing FCM Status Endpoint ===")
        
        try:
            response = self.session.get(f"{BACKEND_URL}/fcm/status")
            self.log(f"FCM Status Response: {response.status_code}")
            
            if response.status_code == 200:
                data = response.json()
                self.log(f"FCM Status Data: {json.dumps(data, indent=2)}")
                
                # Check expected fields
                expected_response = {
                    "fcm_initialized": True,
                    "project_id": "grudge-d1a43",
                    "message": "Firebase Admin SDK is ready"
                }
                
                success = True
                for key, expected_value in expected_response.items():
                    if key not in data:
                        self.log(f"❌ Missing field: {key}", "ERROR")
                        success = False
                    elif data[key] != expected_value:
                        self.log(f"❌ Field {key}: expected {expected_value}, got {data[key]}", "ERROR")
                        success = False
                
                if success:
                    self.log("✅ FCM Status endpoint working correctly")
                    return True
                else:
                    self.log("❌ FCM Status endpoint response doesn't match expected format")
                    return False
            else:
                self.log(f"❌ FCM Status endpoint failed with status {response.status_code}", "ERROR")
                return False
                
        except Exception as e:
            self.log(f"❌ FCM Status test failed: {e}", "ERROR")
            return False
    
    def register_test_user(self, email_suffix=""):
        """Register a test user and return auth token"""
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        email = f"fcm_test_{timestamp}{email_suffix}@test.com"
        
        user_data = {
            "email": email,
            "password": "testpass123",
            "name": f"FCM Test User{email_suffix}",
            "dupr_rating": 4.0
        }
        
        try:
            response = self.session.post(f"{BACKEND_URL}/auth/register", json=user_data)
            if response.status_code == 200:
                data = response.json()
                token = data["session_token"]
                self.user_tokens[email] = token
                self.log(f"✅ Registered user: {email}")
                return token, data["user_id"], email
            else:
                self.log(f"❌ User registration failed: {response.status_code} - {response.text}", "ERROR")
                return None, None, None
        except Exception as e:
            self.log(f"❌ User registration error: {e}", "ERROR")
            return None, None, None
    
    def test_push_token_update(self):
        """Test 2: Push Token Update Endpoint"""
        self.log("=== Testing Push Token Update ===")
        
        # Register a test user first
        token, user_id, email = self.register_test_user("_push")
        if not token:
            return False
        
        try:
            # Test updating push token
            push_token_data = {
                "push_token": "test_fcm_token_123",
                "token_type": "fcm"
            }
            
            headers = {"Authorization": f"Bearer {token}"}
            response = self.session.post(
                f"{BACKEND_URL}/auth/update-push-token", 
                json=push_token_data,
                headers=headers
            )
            
            self.log(f"Push Token Update Response: {response.status_code}")
            
            if response.status_code == 200:
                data = response.json()
                self.log(f"Push Token Update Data: {json.dumps(data, indent=2)}")
                
                # Verify the token was stored by checking user profile
                profile_response = self.session.get(f"{BACKEND_URL}/auth/me", headers=headers)
                if profile_response.status_code == 200:
                    # Note: The /auth/me endpoint might not return push_token for security
                    # But the update should have succeeded if we got 200
                    self.log("✅ Push token update successful")
                    self.test_data["fcm_user"] = {"token": token, "user_id": user_id, "email": email}
                    return True
                else:
                    self.log("❌ Could not verify push token storage", "ERROR")
                    return False
            else:
                self.log(f"❌ Push token update failed: {response.status_code} - {response.text}", "ERROR")
                return False
                
        except Exception as e:
            self.log(f"❌ Push token update test failed: {e}", "ERROR")
            return False
    
    def test_notification_endpoint(self):
        """Test 3: Test Notification Endpoint"""
        self.log("=== Testing Test Notification Endpoint ===")
        
        # Use the user from push token test or register a new one
        if "fcm_user" in self.test_data:
            token = self.test_data["fcm_user"]["token"]
            user_id = self.test_data["fcm_user"]["user_id"]
        else:
            token, user_id, email = self.register_test_user("_notif")
            if not token:
                return False
        
        try:
            notification_data = {
                "title": "Test Title",
                "message": "Test Message"
            }
            
            headers = {"Authorization": f"Bearer {token}"}
            response = self.session.post(
                f"{BACKEND_URL}/test/send-notification",
                json=notification_data,
                headers=headers
            )
            
            self.log(f"Test Notification Response: {response.status_code}")
            
            if response.status_code == 200:
                data = response.json()
                self.log(f"Test Notification Data: {json.dumps(data, indent=2)}")
                
                # Check expected response format
                if "message" in data and "title" in data and "body" in data:
                    if data["title"] == "Test Title" and data["body"] == "Test Message":
                        self.log("✅ Test notification endpoint working correctly")
                        return True
                    else:
                        self.log("❌ Test notification response data mismatch", "ERROR")
                        return False
                else:
                    self.log("❌ Test notification response missing expected fields", "ERROR")
                    return False
            else:
                self.log(f"❌ Test notification failed: {response.status_code} - {response.text}", "ERROR")
                return False
                
        except Exception as e:
            self.log(f"❌ Test notification endpoint failed: {e}", "ERROR")
            return False
    
    def test_notification_trigger_via_practice(self):
        """Test 4: Notification Trigger via Practice Creation"""
        self.log("=== Testing Notification Trigger via Practice Creation ===")
        
        try:
            # Register two users
            token1, user_id1, email1 = self.register_test_user("_team1")
            token2, user_id2, email2 = self.register_test_user("_team2")
            
            if not token1 or not token2:
                return False
            
            # User 1 creates a team
            team_data = {"name": f"FCM Test Team {datetime.now().strftime('%H%M%S')}"}
            headers1 = {"Authorization": f"Bearer {token1}"}
            
            team_response = self.session.post(f"{BACKEND_URL}/teams", json=team_data, headers=headers1)
            if team_response.status_code != 200:
                self.log(f"❌ Team creation failed: {team_response.status_code}", "ERROR")
                return False
            
            team = team_response.json()
            team_id = team["team_id"]
            invite_code = team["invite_code"]
            self.log(f"✅ Created team: {team['name']} with invite code: {invite_code}")
            
            # User 2 joins the team
            join_data = {"invite_code": invite_code}
            headers2 = {"Authorization": f"Bearer {token2}"}
            
            join_response = self.session.post(f"{BACKEND_URL}/teams/join-request", json=join_data, headers=headers2)
            if join_response.status_code != 200:
                self.log(f"❌ Team join request failed: {join_response.status_code}", "ERROR")
                return False
            
            # User 1 approves the join request
            requests_response = self.session.get(f"{BACKEND_URL}/teams/{team_id}/join-requests", headers=headers1)
            if requests_response.status_code != 200:
                self.log(f"❌ Getting join requests failed: {requests_response.status_code}", "ERROR")
                return False
            
            join_requests = requests_response.json()
            if not join_requests:
                self.log("❌ No join requests found", "ERROR")
                return False
            
            request_id = join_requests[0]["request_id"]
            approve_data = {"action": "approve"}
            
            approve_response = self.session.post(
                f"{BACKEND_URL}/teams/{team_id}/join-requests/{request_id}/respond",
                json=approve_data,
                headers=headers1
            )
            
            if approve_response.status_code != 200:
                self.log(f"❌ Approving join request failed: {approve_response.status_code}", "ERROR")
                return False
            
            self.log("✅ User 2 successfully joined the team")
            
            # Update push tokens for both users
            push_data1 = {"push_token": f"fcm_token_user1_{uuid.uuid4().hex[:8]}", "token_type": "fcm"}
            push_data2 = {"push_token": f"fcm_token_user2_{uuid.uuid4().hex[:8]}", "token_type": "fcm"}
            
            self.session.post(f"{BACKEND_URL}/auth/update-push-token", json=push_data1, headers=headers1)
            self.session.post(f"{BACKEND_URL}/auth/update-push-token", json=push_data2, headers=headers2)
            
            # Create a practice (this should trigger notifications)
            practice_data = {
                "date": "2025-02-15",
                "time": "18:00",
                "location": "FCM Test Court",
                "location_name": "Test Venue",
                "location_address": "123 Test St, Test City",
                "max_participants": 8
            }
            
            practice_response = self.session.post(
                f"{BACKEND_URL}/teams/{team_id}/practices",
                json=practice_data,
                headers=headers1
            )
            
            if practice_response.status_code == 200:
                practice = practice_response.json()
                self.log(f"✅ Created practice: {practice['practice_id']}")
                
                # Check if notifications were created for team members
                # Note: We can't easily verify push notifications were sent without real devices
                # But we can verify the practice creation succeeded
                self.log("✅ Practice creation completed - notifications should have been triggered")
                return True
            else:
                self.log(f"❌ Practice creation failed: {practice_response.status_code} - {practice_response.text}", "ERROR")
                return False
                
        except Exception as e:
            self.log(f"❌ Notification trigger test failed: {e}", "ERROR")
            return False
    
    def run_all_tests(self):
        """Run all FCM integration tests"""
        self.log("🚀 Starting FCM Integration Tests")
        self.log(f"Backend URL: {BACKEND_URL}")
        
        results = {}
        
        # Test 1: FCM Status
        results["fcm_status"] = self.test_fcm_status()
        
        # Test 2: Push Token Update
        results["push_token_update"] = self.test_push_token_update()
        
        # Test 3: Test Notification Endpoint
        results["test_notification"] = self.test_notification_endpoint()
        
        # Test 4: Notification Trigger
        results["notification_trigger"] = self.test_notification_trigger_via_practice()
        
        # Summary
        self.log("\n" + "="*60)
        self.log("📊 FCM INTEGRATION TEST RESULTS")
        self.log("="*60)
        
        passed = 0
        total = len(results)
        
        for test_name, result in results.items():
            status = "✅ PASS" if result else "❌ FAIL"
            self.log(f"{test_name.replace('_', ' ').title()}: {status}")
            if result:
                passed += 1
        
        self.log(f"\nOverall: {passed}/{total} tests passed")
        
        if passed == total:
            self.log("🎉 ALL FCM INTEGRATION TESTS PASSED!")
            return True
        else:
            self.log(f"⚠️  {total - passed} test(s) failed")
            return False

def main():
    """Main test execution"""
    tester = FCMTester()
    success = tester.run_all_tests()
    
    if success:
        print("\n✅ FCM Integration testing completed successfully")
        sys.exit(0)
    else:
        print("\n❌ FCM Integration testing completed with failures")
        sys.exit(1)

if __name__ == "__main__":
    main()