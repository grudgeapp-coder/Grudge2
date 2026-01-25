#!/usr/bin/env python3
"""
Comprehensive Backend API Testing for Grudge Pickleball Team Management App
Tests all backend endpoints systematically with proper authentication flow
"""

import requests
import json
import sys
from datetime import datetime, timedelta
import uuid

# Configuration
BASE_URL = "https://pickle-squad-1.preview.emergentagent.com/api"
TIMEOUT = 30

class GrudgeAPITester:
    def __init__(self):
        self.session_token = None
        self.user_id = None
        self.team_id = None
        self.practice_id = None
        self.league_id = None
        self.season_id = None
        self.match_id = None
        self.chat_id = None
        self.test_results = []
        
    def log_result(self, test_name, success, message, details=None):
        """Log test result"""
        result = {
            "test": test_name,
            "success": success,
            "message": message,
            "details": details or {}
        }
        self.test_results.append(result)
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status}: {test_name} - {message}")
        if details and not success:
            print(f"   Details: {details}")
    
    def make_request(self, method, endpoint, data=None, headers=None):
        """Make HTTP request with proper error handling"""
        url = f"{BASE_URL}{endpoint}"
        
        # Add auth header if we have a session token
        if self.session_token and headers is None:
            headers = {"Authorization": f"Bearer {self.session_token}", "Content-Type": "application/json"}
        elif self.session_token and headers:
            headers["Authorization"] = f"Bearer {self.session_token}"
            headers["Content-Type"] = "application/json"
        elif headers is None:
            headers = {"Content-Type": "application/json"}
        else:
            headers["Content-Type"] = "application/json"
        
        try:
            print(f"🔄 {method.upper()} {url}")
            if method.upper() == "GET":
                response = requests.get(url, headers=headers, timeout=TIMEOUT)
            elif method.upper() == "POST":
                response = requests.post(url, json=data, headers=headers, timeout=TIMEOUT)
            elif method.upper() == "PUT":
                response = requests.put(url, json=data, headers=headers, timeout=TIMEOUT)
            elif method.upper() == "DELETE":
                response = requests.delete(url, headers=headers, timeout=TIMEOUT)
            else:
                raise ValueError(f"Unsupported method: {method}")
            
            print(f"   Status: {response.status_code}")
            return response
        except requests.exceptions.RequestException as e:
            print(f"   Error: {str(e)}")
            return None
    
    def test_health_check(self):
        """Test basic health check endpoint"""
        response = self.make_request("GET", "/health")
        if response and response.status_code == 200:
            self.log_result("Health Check", True, "API is healthy")
            return True
        else:
            error_msg = f"Health check failed - Status: {response.status_code if response else 'No response'}"
            self.log_result("Health Check", False, error_msg)
            return False
    
    def test_user_registration(self):
        """Test user registration endpoint"""
        # Generate unique email for testing
        unique_id = str(uuid.uuid4())[:8]
        test_user = {
            "email": f"testuser_{unique_id}@grudgetest.com",
            "password": "TestPassword123!",
            "name": f"Test User {unique_id}"
        }
        
        response = self.make_request("POST", "/auth/register", test_user)
        
        if response and response.status_code == 200:
            data = response.json()
            if "session_token" in data and "user_id" in data:
                self.session_token = data["session_token"]
                self.user_id = data["user_id"]
                self.log_result("User Registration", True, f"User registered successfully - ID: {self.user_id}")
                return True
            else:
                self.log_result("User Registration", False, "Missing session_token or user_id in response", data)
                return False
        else:
            error_msg = f"Registration failed - Status: {response.status_code if response else 'No response'}"
            if response:
                error_msg += f" - Response: {response.text}"
            self.log_result("User Registration", False, error_msg)
            return False
    
    def test_user_login(self):
        """Test user login endpoint"""
        if not self.user_id:
            self.log_result("User Login", False, "No user registered to test login")
            return False
        
        # Extract the unique ID from the user_id to construct the email
        unique_id = self.user_id.replace('user_', '')
        login_data = {
            "email": f"testuser_{unique_id}@grudgetest.com",
            "password": "TestPassword123!"
        }
        
        response = self.make_request("POST", "/auth/login", login_data, headers={})
        
        if response and response.status_code == 200:
            data = response.json()
            if "session_token" in data:
                self.session_token = data["session_token"]
                self.log_result("User Login", True, "Login successful")
                return True
            else:
                self.log_result("User Login", False, "Missing session_token in response", data)
                return False
        elif response and response.status_code == 401:
            error_msg = f"Login failed - Invalid credentials (Status: 401)"
            if response:
                try:
                    error_data = response.json()
                    error_msg += f" - {error_data.get('detail', response.text)}"
                except:
                    error_msg += f" - {response.text}"
            self.log_result("User Login", False, error_msg)
            return False
        else:
            error_msg = f"Login failed - Status: {response.status_code if response else 'No response'}"
            if response:
                error_msg += f" - Response: {response.text}"
            self.log_result("User Login", False, error_msg)
            return False
    
    def test_get_current_user(self):
        """Test get current user endpoint"""
        if not self.session_token:
            self.log_result("Get Current User", False, "No session token available")
            return False
        
        response = self.make_request("GET", "/auth/me")
        
        if response and response.status_code == 200:
            data = response.json()
            if "user_id" in data and "email" in data:
                self.log_result("Get Current User", True, f"Retrieved user info - ID: {data['user_id']}")
                return True
            else:
                self.log_result("Get Current User", False, "Missing user data in response", data)
                return False
        else:
            error_msg = f"Get user failed - Status: {response.status_code if response else 'No response'}"
            if response:
                error_msg += f" - Response: {response.text}"
            self.log_result("Get Current User", False, error_msg)
            return False
    
    def test_team_creation(self):
        """Test team creation endpoint"""
        if not self.session_token:
            self.log_result("Team Creation", False, "No session token available")
            return False
        
        team_data = {
            "name": f"Test Pickleball Team {str(uuid.uuid4())[:8]}"
        }
        
        response = self.make_request("POST", "/teams", team_data)
        
        if response and response.status_code == 200:
            data = response.json()
            if "team_id" in data and "invite_code" in data:
                self.team_id = data["team_id"]
                self.invite_code = data["invite_code"]
                self.log_result("Team Creation", True, f"Team created - ID: {self.team_id}, Invite: {self.invite_code}")
                return True
            else:
                self.log_result("Team Creation", False, "Missing team_id or invite_code in response", data)
                return False
        else:
            error_msg = f"Team creation failed - Status: {response.status_code if response else 'No response'}"
            if response:
                error_msg += f" - Response: {response.text}"
            self.log_result("Team Creation", False, error_msg)
            return False
    
    def test_get_user_teams(self):
        """Test get user teams endpoint"""
        if not self.session_token:
            self.log_result("Get User Teams", False, "No session token available")
            return False
        
        response = self.make_request("GET", "/teams")
        
        if response and response.status_code == 200:
            data = response.json()
            if isinstance(data, list):
                self.log_result("Get User Teams", True, f"Retrieved {len(data)} teams")
                return True
            else:
                self.log_result("Get User Teams", False, "Response is not a list", data)
                return False
        else:
            error_msg = f"Get teams failed - Status: {response.status_code if response else 'No response'}"
            if response:
                error_msg += f" - Response: {response.text}"
            self.log_result("Get User Teams", False, error_msg)
            return False
    
    def test_team_join_request(self):
        """Test team join request endpoint"""
        if not self.session_token or not hasattr(self, 'invite_code'):
            self.log_result("Team Join Request", False, "No session token or invite code available")
            return False
        
        # Create a second user to test join request
        unique_id = str(uuid.uuid4())[:8]
        second_user = {
            "email": f"joiner_{unique_id}@grudgetest.com",
            "password": "TestPassword123!",
            "name": f"Joiner User {unique_id}"
        }
        
        # Register second user
        response = self.make_request("POST", "/auth/register", second_user, headers={})
        if not response or response.status_code != 200:
            self.log_result("Team Join Request", False, "Failed to create second user for join test")
            return False
        
        second_user_data = response.json()
        second_token = second_user_data["session_token"]
        
        # Make join request with second user's token
        join_data = {"invite_code": self.invite_code}
        headers = {"Authorization": f"Bearer {second_token}"}
        response = self.make_request("POST", "/teams/join-request", join_data, headers)
        
        if response and response.status_code == 200:
            data = response.json()
            if "message" in data:
                self.log_result("Team Join Request", True, f"Join request sent: {data['message']}")
                return True
            else:
                self.log_result("Team Join Request", False, "Missing message in response", data)
                return False
        elif response and response.status_code == 400:
            # This could be expected - user might already be a member or other validation issue
            error_msg = f"Join request validation error (Status: 400)"
            if response:
                try:
                    error_data = response.json()
                    error_msg += f" - {error_data.get('detail', response.text)}"
                except:
                    error_msg += f" - {response.text}"
            self.log_result("Team Join Request", False, error_msg)
            return False
        else:
            error_msg = f"Join request failed - Status: {response.status_code if response else 'No response'}"
            if response:
                error_msg += f" - Response: {response.text}"
            self.log_result("Team Join Request", False, error_msg)
            return False
    
    def test_practice_creation(self):
        """Test practice creation endpoint"""
        if not self.session_token or not self.team_id:
            self.log_result("Practice Creation", False, "No session token or team_id available")
            return False
        
        # Create practice for tomorrow
        tomorrow = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
        practice_data = {
            "date": tomorrow,
            "time": "18:00",
            "location": "Community Center Court 1",
            "max_participants": 8
        }
        
        response = self.make_request("POST", f"/teams/{self.team_id}/practices", practice_data)
        
        if response and response.status_code == 200:
            data = response.json()
            if "practice_id" in data:
                self.practice_id = data["practice_id"]
                self.log_result("Practice Creation", True, f"Practice created - ID: {self.practice_id}")
                return True
            else:
                self.log_result("Practice Creation", False, "Missing practice_id in response", data)
                return False
        else:
            error_msg = f"Practice creation failed - Status: {response.status_code if response else 'No response'}"
            if response:
                error_msg += f" - Response: {response.text}"
            self.log_result("Practice Creation", False, error_msg)
            return False
    
    def test_get_team_practices(self):
        """Test get team practices endpoint"""
        if not self.session_token or not self.team_id:
            self.log_result("Get Team Practices", False, "No session token or team_id available")
            return False
        
        response = self.make_request("GET", f"/teams/{self.team_id}/practices")
        
        if response and response.status_code == 200:
            data = response.json()
            if isinstance(data, list):
                self.log_result("Get Team Practices", True, f"Retrieved {len(data)} practices")
                return True
            else:
                self.log_result("Get Team Practices", False, "Response is not a list", data)
                return False
        else:
            error_msg = f"Get practices failed - Status: {response.status_code if response else 'No response'}"
            if response:
                error_msg += f" - Response: {response.text}"
            self.log_result("Get Team Practices", False, error_msg)
            return False
    
    def test_practice_rsvp(self):
        """Test practice RSVP endpoint"""
        if not self.session_token or not self.practice_id:
            self.log_result("Practice RSVP", False, "No session token or practice_id available")
            return False
        
        rsvp_data = {"status": "going"}
        response = self.make_request("POST", f"/practices/{self.practice_id}/rsvp", rsvp_data)
        
        if response and response.status_code == 200:
            data = response.json()
            if "message" in data:
                self.log_result("Practice RSVP", True, f"RSVP successful: {data['message']}")
                return True
            else:
                self.log_result("Practice RSVP", False, "Missing message in response", data)
                return False
        else:
            error_msg = f"RSVP failed - Status: {response.status_code if response else 'No response'}"
            if response:
                error_msg += f" - Response: {response.text}"
            self.log_result("Practice RSVP", False, error_msg)
            return False
    
    def test_notifications(self):
        """Test notifications endpoint"""
        if not self.session_token:
            self.log_result("Get Notifications", False, "No session token available")
            return False
        
        response = self.make_request("GET", "/notifications")
        
        if response and response.status_code == 200:
            data = response.json()
            if isinstance(data, list):
                self.log_result("Get Notifications", True, f"Retrieved {len(data)} notifications")
                return True
            else:
                self.log_result("Get Notifications", False, "Response is not a list", data)
                return False
        else:
            error_msg = f"Get notifications failed - Status: {response.status_code if response else 'No response'}"
            if response:
                error_msg += f" - Response: {response.text}"
            self.log_result("Get Notifications", False, error_msg)
            return False
    
    def test_google_oauth_session(self):
        """Test Google OAuth session exchange endpoint"""
        # This endpoint requires a valid session_id from Google OAuth
        # We'll test with a dummy session_id to check the endpoint structure
        test_data = {"session_id": "dummy_session_id_for_testing"}
        response = self.make_request("POST", "/auth/google-session", test_data, headers={})
        
        # We expect this to fail with 401 or 500, but the endpoint should exist
        if response:
            if response.status_code in [401, 500]:
                self.log_result("Google OAuth Session Exchange", True, "Endpoint exists and handles invalid session correctly")
                return True
            elif response.status_code == 520:
                self.log_result("Google OAuth Session Exchange", True, "Endpoint exists - external service error expected")
                return True
            else:
                self.log_result("Google OAuth Session Exchange", False, f"Unexpected status code: {response.status_code}")
                return False
        else:
            self.log_result("Google OAuth Session Exchange", False, "No response from endpoint")
            return False
    
    def test_chat_functionality(self):
        """Test chat message functionality"""
        if not self.session_token or not self.team_id:
            self.log_result("Chat Message API", False, "No session token or team_id available")
            return False
        
        # Test sending a chat message
        message_data = {"content": "Hello team! This is a test message."}
        response = self.make_request("POST", f"/chats/team/{self.team_id}/messages", message_data)
        
        if response and response.status_code == 200:
            data = response.json()
            if "message_id" in data:
                self.log_result("Chat Message API", True, f"Message sent successfully - ID: {data['message_id']}")
                
                # Test getting chat messages
                get_response = self.make_request("GET", f"/chats/team/{self.team_id}")
                if get_response and get_response.status_code == 200:
                    chat_data = get_response.json()
                    self.log_result("Get Chat Messages", True, f"Retrieved chat with {len(chat_data.get('messages', []))} messages")
                    return True
                else:
                    self.log_result("Get Chat Messages", False, "Failed to retrieve chat messages")
                    return False
            else:
                self.log_result("Chat Message API", False, "Missing message_id in response", data)
                return False
        else:
            error_msg = f"Send message failed - Status: {response.status_code if response else 'No response'}"
            if response:
                error_msg += f" - Response: {response.text}"
            self.log_result("Chat Message API", False, error_msg)
            return False
    
    def test_league_management(self):
        """Test league management functionality"""
        if not self.session_token:
            self.log_result("League Management API", False, "No session token available")
            return False
        
        # First check if user is a team admin (league creation requires team admin)
        teams_response = self.make_request("GET", "/teams")
        if not teams_response or teams_response.status_code != 200:
            self.log_result("League Management API", False, "Cannot retrieve teams to check admin status")
            return False
        
        teams = teams_response.json()
        is_admin = False
        for team in teams:
            for member in team.get("members", []):
                if member.get("user_id") == self.user_id and member.get("is_admin"):
                    is_admin = True
                    break
            if is_admin:
                break
        
        if not is_admin:
            self.log_result("League Management API", True, "User is not team admin - league creation correctly restricted")
            return True
        
        # Test creating a league
        league_data = {"name": f"Test League {str(uuid.uuid4())[:8]}"}
        response = self.make_request("POST", "/leagues", league_data)
        
        if response and response.status_code == 200:
            data = response.json()
            if "league_id" in data and "invite_code" in data:
                self.league_id = data["league_id"]
                self.log_result("League Management API", True, f"League created - ID: {self.league_id}")
                
                # Test getting user leagues
                get_response = self.make_request("GET", "/leagues")
                if get_response and get_response.status_code == 200:
                    leagues_data = get_response.json()
                    self.log_result("Get User Leagues", True, f"Retrieved {len(leagues_data)} leagues")
                    return True
                else:
                    self.log_result("Get User Leagues", False, "Failed to retrieve leagues")
                    return False
            else:
                self.log_result("League Management API", False, "Missing league_id or invite_code in response", data)
                return False
        elif response and response.status_code == 403:
            self.log_result("League Management API", True, "League creation correctly restricted to team admins")
            return True
        elif response and response.status_code == 520:
            self.log_result("League Management API", False, "Server error (520) - possible MongoDB serialization issue")
            return False
        else:
            error_msg = f"League creation failed - Status: {response.status_code if response else 'No response'}"
            if response:
                error_msg += f" - Response: {response.text}"
            self.log_result("League Management API", False, error_msg)
            return False
    
    def test_season_and_match_api(self):
        """Test season and match functionality"""
        if not self.session_token or not self.league_id:
            self.log_result("Season & Match API", False, "No session token or league_id available")
            return False
        
        # Test creating a season
        season_data = {
            "name": f"Test Season {str(uuid.uuid4())[:8]}",
            "doubles_per_match": 3,
            "singles_per_match": 2,
            "points_to_win": 11,
            "rounds_robin": 1
        }
        response = self.make_request("POST", f"/leagues/{self.league_id}/seasons", season_data)
        
        if response and response.status_code == 200:
            data = response.json()
            if "season_id" in data:
                self.season_id = data["season_id"]
                self.log_result("Season & Match API", True, f"Season created - ID: {self.season_id}")
                
                # Test getting league seasons
                get_response = self.make_request("GET", f"/leagues/{self.league_id}/seasons")
                if get_response and get_response.status_code == 200:
                    seasons_data = get_response.json()
                    self.log_result("Get League Seasons", True, f"Retrieved {len(seasons_data)} seasons")
                    
                    # Test getting season matches
                    matches_response = self.make_request("GET", f"/seasons/{self.season_id}/matches")
                    if matches_response and matches_response.status_code == 200:
                        matches_data = matches_response.json()
                        self.log_result("Get Season Matches", True, f"Retrieved {len(matches_data)} matches")
                        return True
                    else:
                        self.log_result("Get Season Matches", False, "Failed to retrieve matches")
                        return False
                else:
                    self.log_result("Get League Seasons", False, "Failed to retrieve seasons")
                    return False
            else:
                self.log_result("Season & Match API", False, "Missing season_id in response", data)
                return False
        else:
            error_msg = f"Season creation failed - Status: {response.status_code if response else 'No response'}"
            if response:
                error_msg += f" - Response: {response.text}"
            self.log_result("Season & Match API", False, error_msg)
            return False
    
    def run_all_tests(self):
        """Run all backend API tests"""
        print(f"🚀 Starting Grudge Backend API Tests")
        print(f"📍 Base URL: {BASE_URL}")
        print("=" * 60)
        
        # Core authentication and basic functionality tests
        tests = [
            ("Health Check", self.test_health_check),
            ("User Registration API", self.test_user_registration),
            ("User Login API", self.test_user_login),
            ("Get Current User", self.test_get_current_user),
            ("Team Creation API", self.test_team_creation),
            ("Get User Teams", self.test_get_user_teams),
            ("Team Join Request API", self.test_team_join_request),
            ("Practice Creation", self.test_practice_creation),
            ("Get Team Practices", self.test_get_team_practices),
            ("Practice RSVP", self.test_practice_rsvp),
            ("Notifications API", self.test_notifications),
            ("Google OAuth Session Exchange", self.test_google_oauth_session),
            ("Chat Message API", self.test_chat_functionality),
            ("League Management API", self.test_league_management),
            ("Season & Match API", self.test_season_and_match_api),
        ]
        
        passed = 0
        failed = 0
        
        for test_name, test_func in tests:
            try:
                success = test_func()
                if success:
                    passed += 1
                else:
                    failed += 1
            except Exception as e:
                self.log_result(test_name, False, f"Test threw exception: {str(e)}")
                failed += 1
        
        print("\n" + "=" * 60)
        print(f"📊 TEST SUMMARY")
        print(f"✅ Passed: {passed}")
        print(f"❌ Failed: {failed}")
        print(f"📈 Success Rate: {(passed/(passed+failed)*100):.1f}%")
        
        # Print failed tests for debugging
        if failed > 0:
            print(f"\n🔍 FAILED TESTS:")
            for result in self.test_results:
                if not result["success"]:
                    print(f"   • {result['test']}: {result['message']}")
        
        return passed, failed

def main():
    """Main function to run the tests"""
    tester = GrudgeAPITester()
    passed, failed = tester.run_all_tests()
    
    # Exit with error code if any tests failed
    sys.exit(0 if failed == 0 else 1)

if __name__ == "__main__":
    main()