from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response
from fastapi.responses import JSONResponse, HTMLResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
import httpx
import bcrypt
from jose import jwt, JWTError
import secrets
import random
import string

# Firebase Admin SDK for push notifications
import firebase_admin
from firebase_admin import credentials, messaging
import json

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Initialize Firebase Admin SDK for FCM push notifications
firebase_app = None
firebase_cred_path = ROOT_DIR / 'firebase-adminsdk.json'

# Try loading from environment variable first (for deployment)
firebase_creds_json = os.environ.get('FIREBASE_SERVICE_ACCOUNT_JSON')
if firebase_creds_json:
    try:
        cred_dict = json.loads(firebase_creds_json)
        cred = credentials.Certificate(cred_dict)
        firebase_app = firebase_admin.initialize_app(cred)
        print(f"✅ Firebase Admin SDK initialized from env variable for project: {cred.project_id}")
    except Exception as e:
        print(f"⚠️ Firebase Admin SDK initialization from env failed: {e}")
# Fall back to file if no env variable (for local development)
elif firebase_cred_path.exists():
    try:
        cred = credentials.Certificate(str(firebase_cred_path))
        firebase_app = firebase_admin.initialize_app(cred)
        print(f"✅ Firebase Admin SDK initialized from file for project: {cred.project_id}")
    except Exception as e:
        print(f"⚠️ Firebase Admin SDK initialization from file failed: {e}")
else:
    print(f"⚠️ Firebase credentials not found (env: FIREBASE_SERVICE_ACCOUNT_JSON, file: {firebase_cred_path})")

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ.get('DB_NAME', 'grudge_db')]

# JWT Configuration
JWT_SECRET = os.environ.get('JWT_SECRET', secrets.token_hex(32))
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_DAYS = 7

# Create the main app
app = FastAPI(title="Grudge - Pickleball Team Management API")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ==================== PYDANTIC MODELS ====================

# User Models
class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    dupr_rating: Optional[float] = None

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class User(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    dupr_rating: Optional[float] = None
    created_at: datetime
    push_token: Optional[str] = None
    dupr_rating: Optional[float] = None

class UserPublic(BaseModel):
    user_id: str
    name: str
    picture: Optional[str] = None
    dupr_rating: Optional[float] = None

# Session Models
class SessionResponse(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    session_token: str

# Team Models
class TeamCreate(BaseModel):
    name: str

class TeamMember(BaseModel):
    user_id: str
    name: str
    picture: Optional[str] = None
    role: str = "Player"  # Captain, Co-Captain, Coach, Player, Coordinator
    is_admin: bool = False
    joined_at: datetime
    dupr_rating: Optional[float] = None

class Team(BaseModel):
    team_id: str
    name: str
    invite_code: str
    created_at: datetime
    created_by: str
    members: List[TeamMember] = []
    league_id: Optional[str] = None

class TeamJoinRequest(BaseModel):
    request_id: str
    team_id: str
    user_id: str
    user_name: str
    user_picture: Optional[str] = None
    status: str = "pending"  # pending, approved, denied
    created_at: datetime

# Practice Models
class PracticeCreate(BaseModel):
    date: str  # ISO date string
    time: str
    location: str
    location_name: Optional[str] = None  # Business/venue name
    location_address: Optional[str] = None  # Full address for maps
    max_participants: Optional[int] = None
    is_league_wide: Optional[bool] = False  # If true, this is a league-wide practice
    league_id: Optional[str] = None  # Required if is_league_wide is True

class PracticeAttendee(BaseModel):
    user_id: str
    name: str
    status: str  # going, not_going
    team_id: Optional[str] = None  # Team the attendee belongs to (for league practices)
    team_name: Optional[str] = None  # Team name (for display)

class Practice(BaseModel):
    practice_id: str
    team_id: str
    date: str
    time: str
    location: str
    location_name: Optional[str] = None  # e.g., "Central Park Tennis Courts"
    location_address: Optional[str] = None  # e.g., "123 Main St, City, State"
    max_participants: Optional[int] = None
    created_by: str
    created_at: datetime
    attendees: List[PracticeAttendee] = []
    is_league_wide: Optional[bool] = False  # League-wide practice
    league_id: Optional[str] = None  # League ID if league-wide

# Chat Models
class ChatMessage(BaseModel):
    message_id: str
    chat_id: str
    sender_id: str
    sender_name: str
    sender_picture: Optional[str] = None
    content: str
    created_at: datetime

class Chat(BaseModel):
    chat_id: str
    chat_type: str  # team, practice, match, league
    reference_id: str  # team_id, practice_id, match_id, or league_id
    team_ids: List[str] = []  # For league chats between teams
    messages: List[ChatMessage] = []

# League Models
class LeagueCreate(BaseModel):
    name: str

class LeagueTeam(BaseModel):
    team_id: str
    team_name: str
    joined_at: datetime
    wins: int = 0
    losses: int = 0
    points_for: int = 0
    points_against: int = 0

class League(BaseModel):
    league_id: str
    name: str
    invite_code: str
    manager_id: str
    manager_user_ids: List[str] = []
    created_at: datetime
    teams: List[LeagueTeam] = []
    active_season_id: Optional[str] = None

class LeagueJoinRequest(BaseModel):
    request_id: str
    league_id: str
    team_id: str
    team_name: str
    admin_user_id: str
    status: str = "pending"
    created_at: datetime

# Season Models
class SeasonCreate(BaseModel):
    name: str
    scoring_type: str = "set_based"  # "set_based" (pickleball/tennis) or "head_to_head" (basketball/soccer)
    num_matches: Optional[int] = None
    rounds_robin: Optional[int] = None  # Times each team plays each other
    doubles_per_match: int = 3
    singles_per_match: int = 2
    points_to_win: int = 11
    sets_to_win: int = 1  # 1 = single set, 2 = best of 3, 3 = best of 5

class Season(BaseModel):
    season_id: str
    league_id: str
    name: str
    scoring_type: str = "set_based"  # "set_based" or "head_to_head"
    doubles_per_match: int
    singles_per_match: int
    points_to_win: int
    sets_to_win: int = 1
    status: str = "active"  # active, archived
    created_at: datetime
    matches: List[str] = []

# Match Models
class MatchCreate(BaseModel):
    home_team_id: str
    away_team_id: str
    date: Optional[str] = None
    time: Optional[str] = None
    location: Optional[str] = None

class PlayerAvailability(BaseModel):
    user_id: str
    status: str  # available, maybe, unavailable

class MatchAssignment(BaseModel):
    user_id: str
    name: str
    confirmed: bool = False

class GameScore(BaseModel):
    game_id: str
    game_type: str  # doubles, singles
    home_players: List[str]
    away_players: List[str]
    home_score: int
    away_score: int
    sets: List[Dict[str, int]] = []

class Match(BaseModel):
    match_id: str
    season_id: str
    league_id: str
    home_team_id: str
    away_team_id: str
    home_team_name: str
    away_team_name: str
    date: Optional[str] = None
    time: Optional[str] = None
    location: Optional[str] = None
    status: str = "scheduled"  # scheduled, in_progress, completed, confirmed
    home_availability: List[PlayerAvailability] = []
    away_availability: List[PlayerAvailability] = []
    home_assignments: List[MatchAssignment] = []
    away_assignments: List[MatchAssignment] = []
    games: List[GameScore] = []
    home_final_score: int = 0
    away_final_score: int = 0
    winner_team_id: Optional[str] = None
    score_submitted_by: Optional[str] = None
    score_confirmed: bool = False

# Notification Models
class Notification(BaseModel):
    notification_id: str
    user_id: str
    type: str  # join_request, practice, chat, match_assignment, match_result, league_join
    title: str
    body: str
    data: Dict[str, Any] = {}
    read: bool = False
    created_at: datetime

# ==================== HELPER FUNCTIONS ====================

def generate_id(prefix: str = "") -> str:
    return f"{prefix}{uuid.uuid4().hex[:12]}"

def generate_invite_code(length: int = 8) -> str:
    return ''.join(random.choices(string.ascii_uppercase + string.digits, k=length))

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode(), hashed.encode())

def is_practice_expired(practice: dict, hours_after: int = 3) -> bool:
    """Check if a practice has expired (3 hours after start time by default)"""
    try:
        date_str = practice.get("date", "")
        time_str = practice.get("time", "00:00")
        
        # Parse date and time
        practice_datetime = datetime.strptime(f"{date_str} {time_str}", "%Y-%m-%d %H:%M")
        practice_datetime = practice_datetime.replace(tzinfo=timezone.utc)
        
        # Add the grace period (3 hours after start)
        expiry_time = practice_datetime + timedelta(hours=hours_after)
        
        return datetime.now(timezone.utc) > expiry_time
    except (ValueError, TypeError):
        # If we can't parse, check if date is in the past
        try:
            practice_date = datetime.strptime(date_str, "%Y-%m-%d").date()
            return practice_date < datetime.now(timezone.utc).date()
        except:
            return False

async def cleanup_expired_practices_and_chats(query_filter: dict):
    """Delete expired practices and their associated chats"""
    # Find all practices matching the filter
    practices = await db.practices.find(query_filter, {"practice_id": 1, "date": 1, "time": 1}).to_list(1000)
    
    expired_practice_ids = []
    for practice in practices:
        if is_practice_expired(practice):
            expired_practice_ids.append(practice["practice_id"])
    
    if expired_practice_ids:
        # Batch delete the associated chats using $in operator for better performance
        # Delete practice attendee chats
        attendee_chat_refs = [f"practice_attendees_{pid}" for pid in expired_practice_ids]
        await db.chats.delete_many({
            "chat_type": "practice_attendees",
            "reference_id": {"$in": attendee_chat_refs}
        })
        
        # Delete any other practice-related chats
        await db.chats.delete_many({
            "chat_type": "practice",
            "reference_id": {"$in": expired_practice_ids}
        })
        
        # Delete the practices themselves
        await db.practices.delete_many({
            "practice_id": {"$in": expired_practice_ids}
        })
    
    return len(expired_practice_ids)

def create_jwt_token(user_id: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(days=JWT_EXPIRATION_DAYS)
    payload = {
        "user_id": user_id,
        "exp": expire
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(request: Request) -> Optional[User]:
    # Try Authorization header first
    auth_header = request.headers.get("Authorization")
    token = None
    
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header.split(" ")[1]
    
    # Try cookie
    if not token:
        token = request.cookies.get("session_token")
    
    if not token:
        return None
    
    # Check if it's a JWT token or session token
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("user_id")
        if user_id:
            user_doc = await db.users.find_one({"user_id": user_id}, {"_id": 0})
            if user_doc:
                return User(**user_doc)
    except JWTError:
        pass
    
    # Try session token lookup
    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if session:
        expires_at = session.get("expires_at")
        if expires_at:
            if expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
            if expires_at > datetime.now(timezone.utc):
                user_doc = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
                if user_doc:
                    return User(**user_doc)
    
    return None

async def require_auth(request: Request) -> User:
    user = await get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user

# ==================== PUBLIC PAGES ====================

DELETE_ACCOUNT_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Delete Your Account - Grudge Sports Team Management</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: linear-gradient(135deg, #0A1929 0%, #132F4C 100%); min-height: 100vh; color: #FFFFFF; line-height: 1.6; }
        .container { max-width: 800px; margin: 0 auto; padding: 40px 20px; }
        .header { text-align: center; margin-bottom: 40px; }
        .logo { width: 80px; height: 80px; background: linear-gradient(135deg, #FF6B35, #FF8A5B); border-radius: 20px; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px; font-size: 36px; }
        h1 { font-size: 28px; margin-bottom: 10px; }
        .subtitle { color: #B0C4DE; font-size: 16px; }
        .card { background: rgba(19, 47, 76, 0.8); border-radius: 16px; padding: 30px; margin-bottom: 24px; border: 1px solid rgba(30, 73, 118, 0.5); }
        h2 { font-size: 20px; margin-bottom: 16px; color: #FF6B35; }
        p { color: #B0C4DE; margin-bottom: 16px; }
        .steps { list-style: none; counter-reset: step-counter; }
        .steps li { counter-increment: step-counter; padding: 16px 16px 16px 60px; position: relative; margin-bottom: 12px; background: rgba(10, 25, 41, 0.5); border-radius: 12px; color: #FFFFFF; }
        .steps li::before { content: counter(step-counter); position: absolute; left: 16px; top: 50%; transform: translateY(-50%); width: 32px; height: 32px; background: linear-gradient(135deg, #FF6B35, #FF8A5B); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: bold; }
        .data-item { display: flex; align-items: flex-start; gap: 12px; padding: 12px; background: rgba(10, 25, 41, 0.5); border-radius: 8px; margin-bottom: 12px; }
        .data-item .check { color: #00C853; font-size: 18px; }
        .data-item .cross { color: #FF5252; font-size: 18px; }
        .warning { background: rgba(255, 179, 0, 0.1); border: 1px solid rgba(255, 179, 0, 0.3); border-radius: 12px; padding: 16px; margin-top: 20px; }
        .warning p { color: #FFE57F; margin: 0; }
        .contact-section { text-align: center; padding: 20px; }
        .contact-section a { color: #FF6B35; text-decoration: none; }
        .footer { text-align: center; padding: 30px; color: #6B8299; font-size: 14px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <div class="logo">🏆</div>
            <h1>Delete Your Grudge Account</h1>
            <p class="subtitle">Grudge - Sports Team Management App</p>
        </div>
        <div class="card">
            <h2>📋 How to Delete Your Account</h2>
            <p>Follow these steps to permanently delete your Grudge account:</p>
            <ol class="steps">
                <li>Open the <strong>Grudge</strong> app on your device</li>
                <li>Tap your <strong>profile avatar</strong> in the top-left corner</li>
                <li>Scroll down to the bottom of your Profile page</li>
                <li>Tap the <strong>"Delete Account"</strong> button (shown in red)</li>
                <li>Read the warning and tap <strong>"Delete"</strong> to confirm</li>
                <li>Your account will be permanently deleted</li>
            </ol>
        </div>
        <div class="card">
            <h2>🗑️ Data That Will Be Deleted</h2>
            <div class="data-item"><span class="check">✓</span><span><strong>Account Information:</strong> Email, name, profile picture, skill level</span></div>
            <div class="data-item"><span class="check">✓</span><span><strong>Team Membership:</strong> Your membership from all teams</span></div>
            <div class="data-item"><span class="check">✓</span><span><strong>Match Data:</strong> Assignments, availability, and game scores</span></div>
            <div class="data-item"><span class="check">✓</span><span><strong>Practice Attendance:</strong> All attendance records</span></div>
            <div class="data-item"><span class="check">✓</span><span><strong>Direct Messages:</strong> All private conversations</span></div>
            <div class="data-item"><span class="check">✓</span><span><strong>Notifications & Sessions:</strong> All app data</span></div>
        </div>
        <div class="card">
            <h2>📁 Data Retention</h2>
            <div class="data-item"><span class="cross">•</span><span><strong>Team Chat Messages:</strong> Remain visible but no longer linked to you</span></div>
            <div class="data-item"><span class="cross">•</span><span><strong>Match Results:</strong> Historical scores remain for record-keeping</span></div>
            <div class="data-item"><span class="cross">•</span><span><strong>Timeline:</strong> Deletion is immediate and irreversible</span></div>
            <div class="warning"><p><strong>⚠️ Important:</strong> Account deletion is permanent and cannot be undone. If you're the only admin of a team, transfer admin rights or delete the team first.</p></div>
        </div>
        <div class="card">
            <h2>📧 Need Help?</h2>
            <div class="contact-section">
                <p><strong>Email:</strong> <a href="mailto:support@grudgeapp.com">support@grudgeapp.com</a></p>
                <p style="color: #6B8299; font-size: 14px; margin-top: 12px;">We typically respond within 48 hours</p>
            </div>
        </div>
        <div class="footer">
            <p>© 2025 Grudge Sports Team Management. All rights reserved.</p>
            <p style="margin-top: 8px;">Last updated: February 2025</p>
        </div>
    </div>
</body>
</html>"""

@api_router.get("/delete-account", response_class=HTMLResponse)
async def delete_account_page():
    """Public page explaining how to delete account - for Google Play Store compliance"""
    return HTMLResponse(content=DELETE_ACCOUNT_HTML)

PRIVACY_POLICY_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Privacy Policy - Grudge Sports Team Management</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: linear-gradient(135deg, #0A1929 0%, #132F4C 100%); min-height: 100vh; color: #FFFFFF; line-height: 1.7; }
        .container { max-width: 900px; margin: 0 auto; padding: 40px 20px; }
        .header { text-align: center; margin-bottom: 40px; }
        .logo { width: 80px; height: 80px; background: linear-gradient(135deg, #FF6B35, #FF8A5B); border-radius: 20px; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px; font-size: 36px; }
        h1 { font-size: 32px; margin-bottom: 10px; }
        .subtitle { color: #B0C4DE; font-size: 16px; }
        .effective-date { color: #6B8299; font-size: 14px; margin-top: 10px; }
        .card { background: rgba(19, 47, 76, 0.8); border-radius: 16px; padding: 30px; margin-bottom: 24px; border: 1px solid rgba(30, 73, 118, 0.5); }
        h2 { font-size: 22px; margin-bottom: 16px; color: #FF6B35; }
        h3 { font-size: 18px; margin: 20px 0 12px 0; color: #FFFFFF; }
        p { color: #B0C4DE; margin-bottom: 16px; }
        ul, ol { color: #B0C4DE; margin-left: 24px; margin-bottom: 16px; }
        li { margin-bottom: 8px; }
        .highlight { background: rgba(255, 107, 53, 0.1); border-left: 4px solid #FF6B35; padding: 16px; margin: 16px 0; border-radius: 0 8px 8px 0; }
        .highlight p { margin: 0; color: #FFFFFF; }
        .data-table { width: 100%; border-collapse: collapse; margin: 16px 0; }
        .data-table th, .data-table td { padding: 12px; text-align: left; border-bottom: 1px solid rgba(30, 73, 118, 0.5); }
        .data-table th { color: #FF6B35; font-weight: 600; background: rgba(10, 25, 41, 0.5); }
        .data-table td { color: #B0C4DE; }
        .contact-box { background: rgba(10, 25, 41, 0.5); border-radius: 12px; padding: 20px; text-align: center; }
        .contact-box a { color: #FF6B35; text-decoration: none; }
        .footer { text-align: center; padding: 30px; color: #6B8299; font-size: 14px; }
        a { color: #FF6B35; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <div class="logo">🏆</div>
            <h1>Privacy Policy</h1>
            <p class="subtitle">Grudge - Sports Team Management App</p>
            <p class="effective-date">Effective Date: February 1, 2025 | Last Updated: February 2025</p>
        </div>

        <div class="card">
            <h2>1. Introduction</h2>
            <p>Welcome to Grudge ("we," "our," or "us"). We are committed to protecting your privacy and ensuring you have a positive experience when using our sports team management application ("App").</p>
            <p>This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our mobile application. By using Grudge, you consent to the data practices described in this policy.</p>
            <div class="highlight">
                <p><strong>Summary:</strong> We only collect information necessary to provide our team management services. We do not sell your personal data to third parties.</p>
            </div>
        </div>

        <div class="card">
            <h2>2. Information We Collect</h2>
            <h3>2.1 Information You Provide</h3>
            <table class="data-table">
                <tr><th>Data Type</th><th>Purpose</th></tr>
                <tr><td><strong>Account Information</strong><br>Email, name, password</td><td>Create and manage your account</td></tr>
                <tr><td><strong>Profile Information</strong><br>Profile picture, skill level</td><td>Personalize your experience</td></tr>
                <tr><td><strong>Team Data</strong><br>Team name, member roles</td><td>Enable team management features</td></tr>
                <tr><td><strong>Activity Data</strong><br>Match scores, attendance</td><td>Track team activities</td></tr>
                <tr><td><strong>Communications</strong><br>Chat messages</td><td>Enable team communication</td></tr>
            </table>
            <h3>2.2 Information Collected Automatically</h3>
            <ul>
                <li><strong>Device Information:</strong> Device type, OS version, device identifiers</li>
                <li><strong>Usage Data:</strong> Features used, interaction patterns</li>
                <li><strong>Push Tokens:</strong> To deliver notifications</li>
            </ul>
            <h3>2.3 Information We Do NOT Collect</h3>
            <ul>
                <li>Precise GPS location</li>
                <li>Contacts or phone numbers</li>
                <li>Financial or payment information</li>
                <li>Health or biometric data</li>
            </ul>
        </div>

        <div class="card">
            <h2>3. How We Use Your Information</h2>
            <ul>
                <li><strong>Provide Services:</strong> Create accounts, manage teams, track matches</li>
                <li><strong>Enable Communication:</strong> Team chats and notifications</li>
                <li><strong>Improve the App:</strong> Analyze usage to enhance features</li>
                <li><strong>Ensure Security:</strong> Protect against unauthorized access</li>
            </ul>
            <div class="highlight">
                <p><strong>We do NOT use your information for:</strong> Advertising, marketing to third parties, or selling your data.</p>
            </div>
        </div>

        <div class="card">
            <h2>4. Information Sharing</h2>
            <h3>4.1 With Other Users</h3>
            <p>Your name, profile picture, and team activity are visible to team/league members.</p>
            <h3>4.2 With Service Providers</h3>
            <ul>
                <li><strong>Cloud Hosting:</strong> Secure data storage</li>
                <li><strong>Push Notifications:</strong> Expo Push Service</li>
                <li><strong>Authentication:</strong> Google Sign-In (if used)</li>
            </ul>
            <h3>4.3 What We Never Do</h3>
            <ul>
                <li>We never sell your personal information</li>
                <li>We never share your data with advertisers</li>
            </ul>
        </div>

        <div class="card">
            <h2>5. Data Security</h2>
            <ul>
                <li><strong>Encryption:</strong> Data encrypted in transit (HTTPS/TLS)</li>
                <li><strong>Secure Storage:</strong> Passwords hashed with bcrypt</li>
                <li><strong>Access Controls:</strong> Limited data access</li>
            </ul>
        </div>

        <div class="card">
            <h2>6. Data Retention</h2>
            <ul>
                <li><strong>Account Data:</strong> Retained until you delete your account</li>
                <li><strong>Team Data:</strong> Retained while you're a member</li>
                <li><strong>Match History:</strong> Retained for record-keeping</li>
            </ul>
        </div>

        <div class="card">
            <h2>7. Your Rights</h2>
            <ul>
                <li><strong>Access:</strong> View your data in the Profile screen</li>
                <li><strong>Correction:</strong> Update your profile anytime</li>
                <li><strong>Deletion:</strong> Delete your account via Profile → Delete Account</li>
                <li><strong>Opt-Out:</strong> Disable notifications in device settings</li>
            </ul>
            <p>For data requests, contact us at the email below. See our <a href="/api/delete-account">Account Deletion page</a> for details.</p>
        </div>

        <div class="card">
            <h2>8. Children's Privacy</h2>
            <div class="highlight">
                <p><strong>Important:</strong> Grudge is not intended for children under 13 years of age.</p>
            </div>
            <p>We do not knowingly collect personal information from children under 13. If you believe a child has provided us with personal information, please contact us immediately and we will delete it.</p>
        </div>

        <div class="card">
            <h2>9. Changes to This Policy</h2>
            <p>We may update this Privacy Policy periodically. We will notify you of significant changes through the App or via email. Continued use constitutes acceptance of updates.</p>
        </div>

        <div class="card">
            <h2>10. Contact Us</h2>
            <div class="contact-box">
                <p><strong>Privacy Inquiries:</strong> <a href="mailto:privacy@grudgeapp.com">privacy@grudgeapp.com</a></p>
                <p><strong>General Support:</strong> <a href="mailto:support@grudgeapp.com">support@grudgeapp.com</a></p>
                <p style="color: #6B8299; font-size: 14px; margin-top: 16px;">We respond within 48 hours.</p>
            </div>
        </div>

        <div class="footer">
            <p>© 2025 Grudge Sports Team Management. All rights reserved.</p>
            <p style="margin-top: 8px;">Effective: February 1, 2025</p>
        </div>
    </div>
</body>
</html>"""

@api_router.get("/privacy-policy", response_class=HTMLResponse)
async def privacy_policy_page():
    """Public privacy policy page - for Google Play Store compliance"""
    return HTMLResponse(content=PRIVACY_POLICY_HTML)

async def create_notification(user_id: str, type: str, title: str, body: str, data: Dict[str, Any] = {}):
    notification = {
        "notification_id": generate_id("notif_"),
        "user_id": user_id,
        "type": type,
        "title": title,
        "body": body,
        "data": data,
        "read": False,
        "created_at": datetime.now(timezone.utc)
    }
    await db.notifications.insert_one(notification)
    return notification

async def send_push_notification(user_id: str, title: str, body: str, data: Dict[str, Any] = {}):
    """Send push notification via Expo or FCM"""
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0, "push_token": 1, "push_token_type": 1})
    if not user or not user.get("push_token"):
        return
    
    push_token = user["push_token"]
    token_type = user.get("push_token_type", "expo")
    
    try:
        async with httpx.AsyncClient() as client:
            if token_type == "fcm":
                # Send via FCM directly using HTTP v1 API
                await send_fcm_notification(client, push_token, title, body, data)
            else:
                # Send via Expo push service (works with both Expo tokens and FCM)
                await client.post(
                    "https://exp.host/--/api/v2/push/send",
                    json={
                        "to": push_token,
                        "title": title,
                        "body": body,
                        "data": data,
                        "sound": "default"
                    },
                    headers={"Content-Type": "application/json"}
                )
    except Exception as e:
        logger.error(f"Failed to send push notification: {e}")

async def send_fcm_notification(client: httpx.AsyncClient, token: str, title: str, body: str, data: Dict[str, Any] = {}):
    """Send notification directly via Firebase Admin SDK"""
    global firebase_app
    
    if not firebase_app:
        # Fallback to Expo push service if Firebase not initialized
        logger.warning("Firebase Admin SDK not initialized, using Expo push service fallback")
        await client.post(
            "https://exp.host/--/api/v2/push/send",
            json={
                "to": f"ExponentPushToken[{token}]" if not token.startswith("ExponentPushToken") else token,
                "title": title,
                "body": body,
                "data": data,
                "sound": "default"
            },
            headers={"Content-Type": "application/json"}
        )
        return
    
    try:
        # Convert data values to strings (FCM requirement)
        string_data = {k: str(v) if not isinstance(v, str) else v for k, v in data.items()}
        
        # Build the FCM message using Firebase Admin SDK
        message = messaging.Message(
            notification=messaging.Notification(
                title=title,
                body=body
            ),
            data=string_data,
            token=token,
            android=messaging.AndroidConfig(
                priority='high',
                notification=messaging.AndroidNotification(
                    sound='default',
                    channel_id='default'
                )
            ),
            apns=messaging.APNSConfig(
                payload=messaging.APNSPayload(
                    aps=messaging.Aps(
                        sound='default',
                        badge=1
                    )
                )
            )
        )
        
        # Send the message
        response = messaging.send(message)
        logger.info(f"✅ FCM notification sent successfully: {response}")
        
    except messaging.UnregisteredError:
        logger.warning(f"FCM token is no longer valid: {token[:20]}...")
    except messaging.SenderIdMismatchError:
        logger.error(f"FCM Sender ID mismatch for token: {token[:20]}...")
    except Exception as e:
        logger.error(f"Failed to send FCM notification: {e}")

async def notify_user(user_id: str, type: str, title: str, body: str, data: Dict[str, Any] = {}):
    """Create in-app notification AND send push notification"""
    # Create the in-app notification
    notification = await create_notification(user_id, type, title, body, data)
    
    # Also send push notification (fire and forget)
    await send_push_notification(user_id, title, body, {**data, "type": type})

# ==================== AUTH ROUTES ====================

@api_router.post("/auth/register", response_model=SessionResponse)
async def register(user_data: UserCreate, response: Response):
    # Check if user exists
    existing = await db.users.find_one({"email": user_data.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_id = generate_id("user_")
    hashed_password = hash_password(user_data.password)
    
    user_doc = {
        "user_id": user_id,
        "email": user_data.email,
        "name": user_data.name,
        "password": hashed_password,
        "picture": None,
        "created_at": datetime.now(timezone.utc),
        "push_token": None,
        "dupr_rating": user_data.dupr_rating
    }
    
    await db.users.insert_one(user_doc)
    
    # Create session
    session_token = create_jwt_token(user_id)
    
    response.set_cookie(
        key="session_token",
        value=session_token,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=JWT_EXPIRATION_DAYS * 24 * 60 * 60
    )
    
    return SessionResponse(
        user_id=user_id,
        email=user_data.email,
        name=user_data.name,
        picture=None,
        session_token=session_token
    )

@api_router.post("/auth/login", response_model=SessionResponse)
async def login(credentials: UserLogin, response: Response):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not verify_password(credentials.password, user.get("password", "")):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    session_token = create_jwt_token(user["user_id"])
    
    response.set_cookie(
        key="session_token",
        value=session_token,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=JWT_EXPIRATION_DAYS * 24 * 60 * 60
    )
    
    return SessionResponse(
        user_id=user["user_id"],
        email=user["email"],
        name=user["name"],
        picture=user.get("picture"),
        session_token=session_token
    )

@api_router.post("/auth/google-session")
async def exchange_google_session(request: Request, response: Response):
    """Exchange Emergent Google OAuth session_id for app session"""
    body = await request.json()
    session_id = body.get("session_id")
    
    if not session_id:
        raise HTTPException(status_code=400, detail="session_id required")
    
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": session_id}
            )
            
            if resp.status_code != 200:
                raise HTTPException(status_code=401, detail="Invalid session")
            
            user_data = resp.json()
    except Exception as e:
        logger.error(f"Google OAuth error: {e}")
        raise HTTPException(status_code=500, detail="Authentication failed")
    
    # Check if user exists
    existing = await db.users.find_one({"email": user_data["email"]}, {"_id": 0})
    
    if existing:
        user_id = existing["user_id"]
    else:
        user_id = generate_id("user_")
        user_doc = {
            "user_id": user_id,
            "email": user_data["email"],
            "name": user_data["name"],
            "picture": user_data.get("picture"),
            "created_at": datetime.now(timezone.utc),
            "push_token": None
        }
        await db.users.insert_one(user_doc)
    
    session_token = create_jwt_token(user_id)
    
    # Store session
    await db.user_sessions.update_one(
        {"user_id": user_id},
        {
            "$set": {
                "session_token": session_token,
                "expires_at": datetime.now(timezone.utc) + timedelta(days=JWT_EXPIRATION_DAYS),
                "created_at": datetime.now(timezone.utc)
            }
        },
        upsert=True
    )
    
    response.set_cookie(
        key="session_token",
        value=session_token,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=JWT_EXPIRATION_DAYS * 24 * 60 * 60
    )
    
    user_doc = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    
    return SessionResponse(
        user_id=user_id,
        email=user_doc["email"],
        name=user_doc["name"],
        picture=user_doc.get("picture"),
        session_token=session_token
    )

@api_router.get("/auth/me")
async def get_me(request: Request):
    user = await require_auth(request)
    user_doc = await db.users.find_one({"user_id": user.user_id}, {"_id": 0})
    return {
        "user_id": user.user_id,
        "email": user.email,
        "name": user.name,
        "picture": user.picture,
        "phone": user_doc.get("phone"),
        "dupr_rating": user_doc.get("dupr_rating")
    }

@api_router.put("/auth/profile")
async def update_profile(request: Request):
    user = await require_auth(request)
    body = await request.json()
    
    update_data = {}
    
    if "name" in body and body["name"]:
        update_data["name"] = body["name"]
    
    if "phone" in body:
        update_data["phone"] = body["phone"]
    
    if "picture" in body:
        update_data["picture"] = body["picture"]
    
    if "dupr_rating" in body:
        update_data["dupr_rating"] = body["dupr_rating"]
    
    if update_data:
        await db.users.update_one(
            {"user_id": user.user_id},
            {"$set": update_data}
        )
        
        # Propagate name and picture changes to all team memberships
        team_update = {}
        if "name" in update_data:
            team_update["members.$.name"] = update_data["name"]
        if "picture" in update_data:
            team_update["members.$.picture"] = update_data["picture"]
        if "dupr_rating" in update_data:
            team_update["members.$.dupr_rating"] = update_data["dupr_rating"]
        if "phone" in update_data:
            team_update["members.$.phone"] = update_data["phone"]
        
        if team_update:
            # Update all teams where user is a member using bulk update
            await db.teams.update_many(
                {"members.user_id": user.user_id},
                {"$set": team_update}
            )
        
        # Propagate name changes to match assignments
        if "name" in update_data:
            new_name = update_data["name"]
            
            # Update home_assignments in all matches
            await db.matches.update_many(
                {"home_assignments.user_id": user.user_id},
                {"$set": {"home_assignments.$.name": new_name}}
            )
            
            # Update away_assignments in all matches
            await db.matches.update_many(
                {"away_assignments.user_id": user.user_id},
                {"$set": {"away_assignments.$.name": new_name}}
            )
            
            # Update practice attendees
            await db.practices.update_many(
                {"attendees.user_id": user.user_id},
                {"$set": {"attendees.$.name": new_name}}
            )
    
    user_doc = await db.users.find_one({"user_id": user.user_id}, {"_id": 0})
    return {
        "user_id": user_doc["user_id"],
        "email": user_doc["email"],
        "name": user_doc["name"],
        "picture": user_doc.get("picture"),
        "phone": user_doc.get("phone"),
        "dupr_rating": user_doc.get("dupr_rating")
    }

@api_router.post("/auth/logout")
async def logout(request: Request, response: Response):
    user = await get_current_user(request)
    if user:
        await db.user_sessions.delete_many({"user_id": user.user_id})
    
    response.delete_cookie("session_token")
    return {"message": "Logged out"}

@api_router.delete("/auth/account")
async def delete_account(request: Request, response: Response):
    """Permanently delete a user account and all associated data"""
    user = await require_auth(request)
    
    user_id = user.user_id
    
    # Remove user from all teams
    await db.teams.update_many(
        {"members.user_id": user_id},
        {"$pull": {"members": {"user_id": user_id}}}
    )
    
    # Remove user from match assignments
    await db.matches.update_many(
        {"home_assignments.user_id": user_id},
        {"$pull": {"home_assignments": {"user_id": user_id}}}
    )
    await db.matches.update_many(
        {"away_assignments.user_id": user_id},
        {"$pull": {"away_assignments": {"user_id": user_id}}}
    )
    
    # Remove user from match availability lists
    await db.matches.update_many(
        {"home_availability.user_id": user_id},
        {"$pull": {"home_availability": {"user_id": user_id}}}
    )
    await db.matches.update_many(
        {"away_availability.user_id": user_id},
        {"$pull": {"away_availability": {"user_id": user_id}}}
    )
    
    # Remove user from practice attendees
    await db.practices.update_many(
        {"attendees.user_id": user_id},
        {"$pull": {"attendees": {"user_id": user_id}}}
    )
    
    # Remove user as league manager
    await db.leagues.update_many(
        {"manager_user_ids": user_id},
        {"$pull": {"manager_user_ids": user_id}}
    )
    
    # Delete user's notifications
    await db.notifications.delete_many({"user_id": user_id})
    
    # Delete user's DM chats
    await db.chats.delete_many({
        "chat_type": "dm",
        "participants": user_id
    })
    
    # Remove user from chat participants in group chats
    await db.chats.update_many(
        {"participants": user_id},
        {"$pull": {"participants": user_id}}
    )
    
    # Delete user sessions
    await db.user_sessions.delete_many({"user_id": user_id})
    
    # Finally, delete the user account
    await db.users.delete_one({"user_id": user_id})
    
    response.delete_cookie("session_token")
    return {"message": "Account deleted successfully"}

@api_router.post("/auth/update-push-token")
async def update_push_token(request: Request):
    user = await require_auth(request)
    body = await request.json()
    push_token = body.get("push_token")
    token_type = body.get("token_type", "expo")  # 'expo' or 'fcm'
    
    await db.users.update_one(
        {"user_id": user.user_id},
        {"$set": {"push_token": push_token, "push_token_type": token_type}}
    )
    
    return {"message": "Push token updated"}

@api_router.get("/fcm/status")
async def get_fcm_status():
    """Check if FCM is properly configured"""
    global firebase_app
    return {
        "fcm_initialized": firebase_app is not None,
        "project_id": firebase_app.project_id if firebase_app else None,
        "message": "Firebase Admin SDK is ready" if firebase_app else "Firebase Admin SDK not initialized"
    }

@api_router.post("/test/send-notification")
async def test_send_notification(request: Request):
    """Test endpoint to send a push notification to the authenticated user"""
    user = await require_auth(request)
    
    body = await request.json()
    title = body.get("title", "Test Notification")
    message = body.get("message", "This is a test push notification from Grudge!")
    
    # Send the push notification
    await send_push_notification(
        user.user_id, 
        title, 
        message, 
        {"type": "test", "test_id": str(uuid.uuid4())}
    )
    
    return {
        "message": "Test notification sent",
        "title": title,
        "body": message
    }

# ==================== TEAM ROUTES ====================

@api_router.post("/teams")
async def create_team(team_data: TeamCreate, request: Request):
    user = await require_auth(request)
    
    # Check if user is already in 5 teams
    user_teams = await db.teams.count_documents({"members.user_id": user.user_id})
    if user_teams >= 5:
        raise HTTPException(status_code=400, detail="Maximum 5 teams allowed")
    
    team_id = generate_id("team_")
    invite_code = generate_invite_code()
    
    team = {
        "team_id": team_id,
        "name": team_data.name,
        "invite_code": invite_code,
        "created_at": datetime.now(timezone.utc),
        "created_by": user.user_id,
        "members": [{
            "user_id": user.user_id,
            "name": user.name,
            "picture": user.picture,
            "role": "Captain",
            "is_admin": True,
            "joined_at": datetime.now(timezone.utc),
            "dupr_rating": user.dupr_rating
        }],
        "league_id": None
    }
    
    await db.teams.insert_one(team)
    
    # Create team chat
    chat = {
        "chat_id": generate_id("chat_"),
        "chat_type": "team",
        "reference_id": team_id,
        "team_ids": [team_id],
        "messages": []
    }
    await db.chats.insert_one(chat)
    
    # Remove _id before returning
    team.pop("_id", None)
    return team

@api_router.get("/teams")
async def get_user_teams(request: Request):
    user = await require_auth(request)
    
    teams = await db.teams.find(
        {"members.user_id": user.user_id},
        {"_id": 0}
    ).to_list(10)
    
    return teams

@api_router.get("/teams/{team_id}")
async def get_team(team_id: str, request: Request):
    user = await require_auth(request)
    
    team = await db.teams.find_one({"team_id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    
    # Check if user is member
    is_member = any(m["user_id"] == user.user_id for m in team.get("members", []))
    if not is_member:
        raise HTTPException(status_code=403, detail="Not a team member")
    
    return team

@api_router.get("/teams/{team_id}/roster")
async def get_team_roster(team_id: str, request: Request):
    """Get a team's roster - accessible if user is in the same league"""
    user = await require_auth(request)
    
    team = await db.teams.find_one({"team_id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    
    # Check if user is a direct member of the team
    is_member = any(m["user_id"] == user.user_id for m in team.get("members", []))
    
    # If not a direct member, check if user is in the same league
    if not is_member:
        team_league_id = team.get("league_id")
        if team_league_id:
            # Check if user's team is in the same league
            user_teams = await db.teams.find({"members.user_id": user.user_id}).to_list(10)
            is_in_same_league = any(t.get("league_id") == team_league_id for t in user_teams)
            
            if not is_in_same_league:
                raise HTTPException(status_code=403, detail="Not authorized to view this roster")
        else:
            raise HTTPException(status_code=403, detail="Not authorized to view this roster")
    
    # Return roster with minimal info (public roster view)
    return {
        "team_id": team["team_id"],
        "name": team["name"],
        "members": [
            {
                "user_id": m["user_id"],
                "name": m["name"],
                "picture": m.get("picture"),
                "role": m.get("role", "Player"),
                "is_admin": m.get("is_admin", False),
                "dupr_rating": m.get("dupr_rating"),
                "phone": m.get("phone")
            }
            for m in team.get("members", [])
        ]
    }

@api_router.post("/teams/join-request")
async def request_join_team(request: Request):
    user = await require_auth(request)
    body = await request.json()
    invite_code = body.get("invite_code")
    
    if not invite_code:
        raise HTTPException(status_code=400, detail="Invite code required")
    
    team = await db.teams.find_one({"invite_code": invite_code}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Invalid invite code")
    
    # Check if already a member
    if any(m["user_id"] == user.user_id for m in team.get("members", [])):
        raise HTTPException(status_code=400, detail="Already a team member")
    
    # Check if user is already in 5 teams
    user_teams = await db.teams.count_documents({"members.user_id": user.user_id})
    if user_teams >= 5:
        raise HTTPException(status_code=400, detail="Maximum 5 teams allowed")
    
    # Check for existing pending request
    existing = await db.team_join_requests.find_one({
        "team_id": team["team_id"],
        "user_id": user.user_id,
        "status": "pending"
    })
    if existing:
        raise HTTPException(status_code=400, detail="Request already pending")
    
    join_request = {
        "request_id": generate_id("req_"),
        "team_id": team["team_id"],
        "user_id": user.user_id,
        "user_name": user.name,
        "user_picture": user.picture,
        "status": "pending",
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.team_join_requests.insert_one(join_request)
    
    # Notify all admins
    for member in team.get("members", []):
        if member.get("is_admin"):
            await create_notification(
                member["user_id"],
                "join_request",
                "New Join Request",
                f"{user.name} wants to join {team['name']}",
                {"team_id": team["team_id"], "request_id": join_request["request_id"]}
            )
    
    return {"message": "Join request sent", "team_name": team["name"]}

@api_router.get("/teams/{team_id}/join-requests")
async def get_team_join_requests(team_id: str, request: Request):
    user = await require_auth(request)
    
    team = await db.teams.find_one({"team_id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    
    # Check if user is admin
    member = next((m for m in team.get("members", []) if m["user_id"] == user.user_id), None)
    if not member or not member.get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin access required")
    
    requests = await db.team_join_requests.find(
        {"team_id": team_id, "status": "pending"},
        {"_id": 0}
    ).to_list(100)
    
    return requests

@api_router.post("/teams/{team_id}/join-requests/{request_id}/respond")
async def respond_join_request(team_id: str, request_id: str, request: Request):
    user = await require_auth(request)
    body = await request.json()
    action = body.get("action")  # approve or deny
    
    if action not in ["approve", "deny"]:
        raise HTTPException(status_code=400, detail="Invalid action")
    
    team = await db.teams.find_one({"team_id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    
    # Check if user is admin
    member = next((m for m in team.get("members", []) if m["user_id"] == user.user_id), None)
    if not member or not member.get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin access required")
    
    join_request = await db.team_join_requests.find_one(
        {"request_id": request_id, "status": "pending"},
        {"_id": 0}
    )
    if not join_request:
        raise HTTPException(status_code=404, detail="Request not found")
    
    if action == "approve":
        # Get requester's info
        requester = await db.users.find_one({"user_id": join_request["user_id"]}, {"_id": 0})
        if not requester:
            raise HTTPException(status_code=404, detail="User not found")
        
        # Add member to team
        new_member = {
            "user_id": requester["user_id"],
            "name": requester["name"],
            "picture": requester.get("picture"),
            "role": "Player",
            "is_admin": False,
            "joined_at": datetime.now(timezone.utc),
            "dupr_rating": requester.get("dupr_rating"),
            "phone": requester.get("phone")
        }
        
        await db.teams.update_one(
            {"team_id": team_id},
            {"$push": {"members": new_member}}
        )
        
        await create_notification(
            join_request["user_id"],
            "join_request",
            "Request Approved",
            f"You've been added to {team['name']}",
            {"team_id": team_id}
        )
    else:
        await create_notification(
            join_request["user_id"],
            "join_request",
            "Request Denied",
            f"Your request to join {team['name']} was denied",
            {"team_id": team_id}
        )
    
    await db.team_join_requests.update_one(
        {"request_id": request_id},
        {"$set": {"status": "approved" if action == "approve" else "denied"}}
    )
    
    return {"message": f"Request {action}d"}

@api_router.put("/teams/{team_id}/members/{member_user_id}/role")
async def update_member_role(team_id: str, member_user_id: str, request: Request):
    user = await require_auth(request)
    body = await request.json()
    new_role = body.get("role")
    
    valid_roles = ["Captain", "Co-Captain", "Coach", "Player", "Coordinator"]
    if new_role not in valid_roles:
        raise HTTPException(status_code=400, detail="Invalid role")
    
    team = await db.teams.find_one({"team_id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    
    # Check if user is admin
    admin = next((m for m in team.get("members", []) if m["user_id"] == user.user_id), None)
    if not admin or not admin.get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin access required")
    
    # If setting Captain, remove Captain from others
    if new_role == "Captain":
        await db.teams.update_one(
            {"team_id": team_id, "members.role": "Captain"},
            {"$set": {"members.$.role": "Player"}}
        )
    
    await db.teams.update_one(
        {"team_id": team_id, "members.user_id": member_user_id},
        {"$set": {"members.$.role": new_role}}
    )
    
    return {"message": "Role updated"}

@api_router.put("/teams/{team_id}/members/{member_user_id}/admin")
async def toggle_member_admin(team_id: str, member_user_id: str, request: Request):
    user = await require_auth(request)
    body = await request.json()
    is_admin = body.get("is_admin", False)
    
    team = await db.teams.find_one({"team_id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    
    # Check if user is admin
    admin = next((m for m in team.get("members", []) if m["user_id"] == user.user_id), None)
    if not admin or not admin.get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin access required")
    
    # Prevent removing admin status if this would leave no admins
    if not is_admin:
        admins = [m for m in team.get("members", []) if m.get("is_admin")]
        if len(admins) <= 1 and member_user_id in [a["user_id"] for a in admins]:
            raise HTTPException(status_code=400, detail="Cannot remove the last admin. Assign another admin first.")
    
    await db.teams.update_one(
        {"team_id": team_id, "members.user_id": member_user_id},
        {"$set": {"members.$.is_admin": is_admin}}
    )
    
    # Notify the user
    target_member = next((m for m in team.get("members", []) if m["user_id"] == member_user_id), None)
    if target_member and member_user_id != user.user_id:
        await create_notification(
            member_user_id,
            "team",
            "Admin Status Changed",
            f"You are now {'an admin' if is_admin else 'no longer an admin'} of {team['name']}",
            {"team_id": team_id}
        )
    
    return {"message": "Admin status updated"}

@api_router.delete("/teams/{team_id}/members/{member_user_id}")
async def remove_team_member(team_id: str, member_user_id: str, request: Request):
    user = await require_auth(request)
    
    team = await db.teams.find_one({"team_id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    
    # Check if user is admin
    admin = next((m for m in team.get("members", []) if m["user_id"] == user.user_id), None)
    if not admin or not admin.get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin access required")
    
    # Can't remove yourself if you're the only admin
    if member_user_id == user.user_id:
        admins = [m for m in team.get("members", []) if m.get("is_admin")]
        if len(admins) <= 1:
            raise HTTPException(status_code=400, detail="Cannot remove only admin")
    
    await db.teams.update_one(
        {"team_id": team_id},
        {"$pull": {"members": {"user_id": member_user_id}}}
    )
    
    await create_notification(
        member_user_id,
        "team",
        "Removed from Team",
        f"You have been removed from {team['name']}",
        {"team_id": team_id}
    )
    
    return {"message": "Member removed"}

@api_router.post("/teams/{team_id}/leave")
async def leave_team(team_id: str, request: Request):
    """Allow a user to leave a team they're a member of"""
    user = await require_auth(request)
    
    team = await db.teams.find_one({"team_id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    
    # Check if user is a member
    member = next((m for m in team.get("members", []) if m["user_id"] == user.user_id), None)
    if not member:
        raise HTTPException(status_code=400, detail="You are not a member of this team")
    
    # Check if user is the only admin
    if member.get("is_admin"):
        admins = [m for m in team.get("members", []) if m.get("is_admin")]
        if len(admins) <= 1:
            raise HTTPException(status_code=400, detail="Cannot leave team as the only admin. Please assign another admin first.")
    
    # Remove user from team
    await db.teams.update_one(
        {"team_id": team_id},
        {"$pull": {"members": {"user_id": user.user_id}}}
    )
    
    # Remove user from any match assignments for this team
    await db.matches.update_many(
        {"$or": [{"home_team_id": team_id}, {"away_team_id": team_id}]},
        {"$pull": {
            "home_assignments": {"user_id": user.user_id},
            "away_assignments": {"user_id": user.user_id},
            "home_availability": {"user_id": user.user_id},
            "away_availability": {"user_id": user.user_id}
        }}
    )
    
    # Remove user from practice attendees for team practices
    await db.practices.update_many(
        {"team_id": team_id},
        {"$pull": {"attendees": {"user_id": user.user_id}}}
    )
    
    return {"message": f"You have left {team['name']}"}

@api_router.delete("/teams/{team_id}")
async def delete_team(team_id: str, request: Request):
    """Permanently delete a team and all associated data (admin only)"""
    user = await require_auth(request)
    
    team = await db.teams.find_one({"team_id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    
    # Check if user is admin
    member = next((m for m in team.get("members", []) if m["user_id"] == user.user_id), None)
    if not member or not member.get("is_admin"):
        raise HTTPException(status_code=403, detail="Only team admins can delete the team")
    
    team_name = team.get("name", "Team")
    
    # Delete all practices for this team
    await db.practices.delete_many({"team_id": team_id})
    
    # Delete all matches where this team participates
    await db.matches.delete_many({
        "$or": [{"home_team_id": team_id}, {"away_team_id": team_id}]
    })
    
    # Delete team chats
    await db.chats.delete_many({"chat_type": "team", "reference_id": team_id})
    await db.chat_messages.delete_many({"chat_type": "team", "reference_id": team_id})
    
    # Delete interteam chats involving this team
    await db.chats.delete_many({
        "chat_type": "interteam",
        "reference_id": {"$regex": f".*{team_id}.*"}
    })
    await db.chat_messages.delete_many({
        "chat_type": "interteam",
        "reference_id": {"$regex": f".*{team_id}.*"}
    })
    
    # Remove team from any leagues
    if team.get("league_id"):
        await db.leagues.update_one(
            {"league_id": team["league_id"]},
            {"$pull": {"teams": {"team_id": team_id}}}
        )
    
    # Delete team join requests
    await db.team_join_requests.delete_many({"team_id": team_id})
    
    # Delete notifications related to this team
    await db.notifications.delete_many({"data.team_id": team_id})
    
    # Finally delete the team
    await db.teams.delete_one({"team_id": team_id})
    
    return {"message": f"Team '{team_name}' has been permanently deleted"}

# ==================== PRACTICE ROUTES ====================

@api_router.post("/teams/{team_id}/practices")
async def create_practice(team_id: str, practice_data: PracticeCreate, request: Request):
    user = await require_auth(request)
    
    team = await db.teams.find_one({"team_id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    
    # Check if user is member
    is_member = any(m["user_id"] == user.user_id for m in team.get("members", []))
    if not is_member:
        raise HTTPException(status_code=403, detail="Not a team member")
    
    practice_id = generate_id("prac_")
    
    practice = {
        "practice_id": practice_id,
        "team_id": team_id,
        "date": practice_data.date,
        "time": practice_data.time,
        "location": practice_data.location,
        "location_name": practice_data.location_name,
        "location_address": practice_data.location_address,
        "max_participants": practice_data.max_participants,
        "created_by": user.user_id,
        "created_at": datetime.now(timezone.utc),
        "attendees": [],
        "is_league_wide": practice_data.is_league_wide or False,
        "league_id": practice_data.league_id,
    }
    
    await db.practices.insert_one(practice)
    
    # Create practice chat
    chat = {
        "chat_id": generate_id("chat_"),
        "chat_type": "practice",
        "reference_id": practice_id,
        "team_ids": [team_id],
        "messages": []
    }
    await db.chats.insert_one(chat)
    
    # Handle notifications based on practice type
    if practice_data.is_league_wide and practice_data.league_id:
        # League-wide practice - notify all league members
        league = await db.leagues.find_one({"league_id": practice_data.league_id}, {"_id": 0})
        if league:
            # Get all teams in the league
            for league_team in league.get("teams", []):
                team_doc = await db.teams.find_one({"team_id": league_team["team_id"]}, {"_id": 0})
                if team_doc:
                    for member in team_doc.get("members", []):
                        if member["user_id"] != user.user_id:
                            await notify_user(
                                member["user_id"],
                                "practice_created",
                                "League-Wide Practice Scheduled",
                                f"League practice/scrimmage on {practice_data.date} at {practice_data.time}. Set your availability!",
                                {"team_id": team_id, "practice_id": practice_id, "league_id": practice_data.league_id, "is_league_wide": True}
                            )
    else:
        # Team practice - notify team members only
        for member in team.get("members", []):
            if member["user_id"] != user.user_id:
                await notify_user(
                    member["user_id"],
                    "practice_created",
                    "New Practice Scheduled",
                    f"Practice on {practice_data.date} at {practice_data.time}",
                    {"team_id": team_id, "practice_id": practice_id}
                )
    
    # Remove _id before returning
    practice.pop("_id", None)
    return practice

@api_router.get("/teams/{team_id}/practices")
async def get_team_practices(team_id: str, request: Request):
    user = await require_auth(request)
    
    team = await db.teams.find_one({"team_id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    
    # Check if user is member
    is_member = any(m["user_id"] == user.user_id for m in team.get("members", []))
    if not is_member:
        raise HTTPException(status_code=403, detail="Not a team member")
    
    # Cleanup expired team practices and their chats (3 hours after start time)
    await cleanup_expired_practices_and_chats({
        "team_id": team_id,
        "$or": [{"is_league_wide": False}, {"is_league_wide": {"$exists": False}}]
    })
    
    # Get team practices (non-league-wide) - filter out expired ones
    all_practices = await db.practices.find(
        {
            "team_id": team_id, 
            "$or": [{"is_league_wide": False}, {"is_league_wide": {"$exists": False}}]
        },
        {"_id": 0}
    ).sort("date", 1).to_list(100)
    
    # Filter to only non-expired practices
    practices = [p for p in all_practices if not is_practice_expired(p)]
    
    # Also get league-wide practices if team is in a league
    if team.get("league_id"):
        # Cleanup expired league-wide practices and their chats
        await cleanup_expired_practices_and_chats({
            "league_id": team["league_id"],
            "is_league_wide": True
        })
        
        # Get league-wide practices
        league_all = await db.practices.find(
            {
                "league_id": team["league_id"], 
                "is_league_wide": True
            },
            {"_id": 0}
        ).sort("date", 1).to_list(100)
        
        # Filter to only non-expired practices
        league_practices = [p for p in league_all if not is_practice_expired(p)]
        practices.extend(league_practices)
        
        # Sort combined list by date and time
        practices.sort(key=lambda x: (x.get("date", ""), x.get("time", "")))
    
    return practices

@api_router.get("/leagues/{league_id}/practices")
async def get_league_practices(league_id: str, request: Request):
    """Get all league-wide practices for a league (future/today only)"""
    user = await require_auth(request)
    
    # Verify user is in a team in this league
    league = await db.leagues.find_one({"league_id": league_id}, {"_id": 0})
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    
    # Check if user's team is in this league
    user_teams = await db.teams.find(
        {"members.user_id": user.user_id},
        {"_id": 0}
    ).to_list(100)
    
    is_in_league = any(t.get("league_id") == league_id for t in user_teams)
    if not is_in_league:
        raise HTTPException(status_code=403, detail="Not a member of this league")
    
    # Get today's date for comparison
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    # Delete past league-wide practices
    await db.practices.delete_many({
        "league_id": league_id,
        "is_league_wide": True,
        "date": {"$lt": today}
    })
    
    # Get future/today league-wide practices only
    practices = await db.practices.find(
        {
            "league_id": league_id, 
            "is_league_wide": True,
            "date": {"$gte": today}
        },
        {"_id": 0}
    ).sort("date", 1).to_list(100)
    
    return practices

@api_router.post("/practices/{practice_id}/rsvp")
async def rsvp_practice(practice_id: str, request: Request):
    user = await require_auth(request)
    body = await request.json()
    status = body.get("status")  # going or not_going
    
    if status not in ["going", "not_going"]:
        raise HTTPException(status_code=400, detail="Invalid status")
    
    practice = await db.practices.find_one({"practice_id": practice_id}, {"_id": 0})
    if not practice:
        raise HTTPException(status_code=404, detail="Practice not found")
    
    # For league-wide practices, check if user is in any team in the league
    if practice.get("is_league_wide") and practice.get("league_id"):
        league = await db.leagues.find_one({"league_id": practice["league_id"]}, {"_id": 0})
        if not league:
            raise HTTPException(status_code=404, detail="League not found")
        
        # Find user's team in the league
        user_team = None
        for league_team in league.get("teams", []):
            team_doc = await db.teams.find_one({"team_id": league_team["team_id"]}, {"_id": 0})
            if team_doc and any(m["user_id"] == user.user_id for m in team_doc.get("members", [])):
                user_team = team_doc
                break
        
        if not user_team:
            raise HTTPException(status_code=403, detail="Not a member of any league team")
        
        team = user_team  # Use this for the attendee info
    else:
        # Team practice - check if user is team member
        team = await db.teams.find_one({"team_id": practice["team_id"]}, {"_id": 0})
        is_member = any(m["user_id"] == user.user_id for m in team.get("members", []))
        if not is_member:
            raise HTTPException(status_code=403, detail="Not a team member")
    
    # Check max participants
    if status == "going" and practice.get("max_participants"):
        going_count = len([a for a in practice.get("attendees", []) if a["status"] == "going"])
        if going_count >= practice["max_participants"]:
            raise HTTPException(status_code=400, detail="Practice is full")
    
    # Create attendee with team info for league practices
    attendee = {
        "user_id": user.user_id, 
        "name": user.name, 
        "status": status,
        "team_id": team["team_id"],
        "team_name": team["name"]
    }
    
    # Remove existing entry if any
    await db.practices.update_one(
        {"practice_id": practice_id},
        {"$pull": {"attendees": {"user_id": user.user_id}}}
    )
    
    # Add new entry
    await db.practices.update_one(
        {"practice_id": practice_id},
        {"$push": {"attendees": attendee}}
    )
    
    return {"message": "RSVP updated"}

# ==================== CHAT ROUTES ====================

# DM (Direct Message) routes - must come before generic chat routes to avoid conflicts
@api_router.get("/chats/dm/{other_user_id}")
async def get_direct_message_chat(other_user_id: str, request: Request):
    """Get or create a direct message chat between two users"""
    user = await require_auth(request)
    
    # Create a consistent reference_id for the DM (sorted user IDs)
    user_ids = sorted([user.user_id, other_user_id])
    reference_id = f"dm_{user_ids[0]}_{user_ids[1]}"
    
    chat = await db.chats.find_one(
        {"chat_type": "dm", "reference_id": reference_id},
        {"_id": 0}
    )
    
    if not chat:
        # Verify other user exists
        other_user = await db.users.find_one({"user_id": other_user_id}, {"_id": 0})
        if not other_user:
            raise HTTPException(status_code=404, detail="User not found")
        
        # Create new DM chat
        chat = {
            "chat_id": generate_id("chat_"),
            "chat_type": "dm",
            "reference_id": reference_id,
            "team_ids": [],
            "participants": [user.user_id, other_user_id],
            "messages": []
        }
        await db.chats.insert_one(chat)
        chat.pop("_id", None)
    
    return chat

@api_router.post("/chats/dm/{other_user_id}/messages")
async def send_direct_message(other_user_id: str, request: Request):
    """Send a direct message to another user"""
    user = await require_auth(request)
    body = await request.json()
    content = body.get("content")
    
    if not content or not content.strip():
        raise HTTPException(status_code=400, detail="Message content required")
    
    # Create a consistent reference_id for the DM (sorted user IDs)
    user_ids = sorted([user.user_id, other_user_id])
    reference_id = f"dm_{user_ids[0]}_{user_ids[1]}"
    
    chat = await db.chats.find_one(
        {"chat_type": "dm", "reference_id": reference_id},
        {"_id": 0}
    )
    
    if not chat:
        # Create new DM chat
        other_user = await db.users.find_one({"user_id": other_user_id}, {"_id": 0})
        if not other_user:
            raise HTTPException(status_code=404, detail="User not found")
        
        chat = {
            "chat_id": generate_id("chat_"),
            "chat_type": "dm",
            "reference_id": reference_id,
            "team_ids": [],
            "participants": [user.user_id, other_user_id],
            "messages": []
        }
        await db.chats.insert_one(chat)
    
    # Get user's picture
    user_doc = await db.users.find_one({"user_id": user.user_id}, {"_id": 0})
    sender_picture = user_doc.get("picture") if user_doc else None
    
    message = {
        "message_id": generate_id("msg_"),
        "chat_id": chat["chat_id"],
        "sender_id": user.user_id,
        "sender_name": user.name,
        "sender_picture": sender_picture,
        "content": content,
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.chats.update_one(
        {"reference_id": reference_id},
        {"$push": {"messages": message}}
    )
    
    # Also store in chat_messages collection for efficient unread counting
    message_doc = {
        **message,
        "chat_type": "dm",
        "reference_id": reference_id,
        "timestamp": message["created_at"]
    }
    await db.chat_messages.insert_one(message_doc)
    
    # Notify the other user
    await create_notification(
        other_user_id,
        "chat",
        f"Message from {user.name}",
        f"{content[:50]}...",
        {"chat_type": "dm", "reference_id": reference_id, "sender_id": user.user_id}
    )
    
    return message

@api_router.get("/chats/dm-list")
async def get_dm_conversations(request: Request):
    """Get all direct message conversations for the current user"""
    user = await require_auth(request)
    
    # Find all DM chats where user is a participant
    chats = await db.chats.find(
        {
            "chat_type": "dm",
            "participants": user.user_id
        },
        {"_id": 0}
    ).to_list(100)
    
    # Enrich with other user's info
    result = []
    for chat in chats:
        other_user_id = next(
            (uid for uid in chat.get("participants", []) if uid != user.user_id),
            None
        )
        if other_user_id:
            other_user = await db.users.find_one({"user_id": other_user_id}, {"_id": 0})
            if other_user:
                last_message = chat.get("messages", [])[-1] if chat.get("messages") else None
                result.append({
                    "chat_id": chat["chat_id"],
                    "reference_id": chat["reference_id"],
                    "other_user": {
                        "user_id": other_user["user_id"],
                        "name": other_user["name"],
                        "picture": other_user.get("picture")
                    },
                    "last_message": last_message.get("content") if last_message else None,
                    "last_message_time": last_message.get("created_at") if last_message else None,
                    "unread_count": 0  # Would need to implement read receipts for accurate count
                })
    
    return result

@api_router.get("/users/team/{team_id}")
async def get_team_users(team_id: str, request: Request):
    """Get all users in a team for DM selection"""
    user = await require_auth(request)
    
    team = await db.teams.find_one({"team_id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    
    # Check if user is a member
    is_member = any(m["user_id"] == user.user_id for m in team.get("members", []))
    if not is_member:
        raise HTTPException(status_code=403, detail="Not a team member")
    
    # Return all team members except the current user
    users = [
        {
            "user_id": m["user_id"],
            "name": m["name"],
            "picture": m.get("picture"),
            "dupr_rating": m.get("dupr_rating"),
            "role": m.get("role", "Player")
        }
        for m in team.get("members", [])
        if m["user_id"] != user.user_id
    ]
    
    return users

@api_router.get("/users/league/{league_id}")
async def get_league_users(league_id: str, request: Request):
    """Get all users in a league for DM selection"""
    user = await require_auth(request)
    
    league = await db.leagues.find_one({"league_id": league_id}, {"_id": 0})
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    
    # Get all team IDs from league
    team_ids = [lt["team_id"] for lt in league.get("teams", [])]
    
    # Fetch all teams in one query
    teams = await db.teams.find(
        {"team_id": {"$in": team_ids}},
        {"_id": 0, "team_id": 1, "name": 1, "members": 1}
    ).to_list(100)
    
    # Build users list
    users = []
    for team in teams:
        for m in team.get("members", []):
            if m["user_id"] != user.user_id:
                users.append({
                    "user_id": m["user_id"],
                    "name": m["name"],
                    "picture": m.get("picture"),
                    "dupr_rating": m.get("dupr_rating"),
                    "team_name": team["name"]
                })
    
    return users

@api_router.get("/chats/practice/{practice_id}/attendees")
async def get_practice_attendee_chat(practice_id: str, request: Request):
    """Get chat for practice attendees only"""
    user = await require_auth(request)
    
    # Verify practice exists and user is attending
    practice = await db.practices.find_one({"practice_id": practice_id}, {"_id": 0})
    if not practice:
        raise HTTPException(status_code=404, detail="Practice not found")
    
    # Check if practice has expired (3 hours after start time)
    if is_practice_expired(practice):
        # Delete the practice and its chat
        await db.chats.delete_many({
            "chat_type": "practice_attendees",
            "reference_id": f"practice_attendees_{practice_id}"
        })
        await db.practices.delete_one({"practice_id": practice_id})
        raise HTTPException(status_code=404, detail="This practice has ended and its chat is no longer available")
    
    is_attending = any(
        a["user_id"] == user.user_id and a["status"] == "going"
        for a in practice.get("attendees", [])
    )
    
    if not is_attending:
        raise HTTPException(status_code=403, detail="You must be attending this practice to access the chat")
    
    reference_id = f"practice_attendees_{practice_id}"
    
    chat = await db.chats.find_one(
        {"chat_type": "practice_attendees", "reference_id": reference_id},
        {"_id": 0}
    )
    
    if not chat:
        # Create chat for practice attendees
        chat = {
            "chat_id": generate_id("chat_"),
            "chat_type": "practice_attendees",
            "reference_id": reference_id,
            "team_ids": [practice["team_id"]],
            "messages": []
        }
        await db.chats.insert_one(chat)
        chat.pop("_id", None)
    
    return chat

@api_router.post("/chats/practice/{practice_id}/attendees/messages")
async def send_practice_attendee_message(practice_id: str, request: Request):
    """Send message to practice attendee chat"""
    user = await require_auth(request)
    body = await request.json()
    content = body.get("content")
    
    if not content or not content.strip():
        raise HTTPException(status_code=400, detail="Message content required")
    
    # Verify practice exists and user is attending
    practice = await db.practices.find_one({"practice_id": practice_id}, {"_id": 0})
    if not practice:
        raise HTTPException(status_code=404, detail="Practice not found")
    
    is_attending = any(
        a["user_id"] == user.user_id and a["status"] == "going"
        for a in practice.get("attendees", [])
    )
    
    if not is_attending:
        raise HTTPException(status_code=403, detail="You must be attending this practice to send messages")
    
    reference_id = f"practice_attendees_{practice_id}"
    
    chat = await db.chats.find_one(
        {"chat_type": "practice_attendees", "reference_id": reference_id},
        {"_id": 0}
    )
    
    if not chat:
        chat = {
            "chat_id": generate_id("chat_"),
            "chat_type": "practice_attendees",
            "reference_id": reference_id,
            "team_ids": [practice["team_id"]],
            "messages": []
        }
        await db.chats.insert_one(chat)
    
    # Get user's picture
    user_doc = await db.users.find_one({"user_id": user.user_id}, {"_id": 0})
    sender_picture = user_doc.get("picture") if user_doc else None
    
    message = {
        "message_id": generate_id("msg_"),
        "chat_id": chat["chat_id"],
        "sender_id": user.user_id,
        "sender_name": user.name,
        "sender_picture": sender_picture,
        "content": content,
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.chats.update_one(
        {"reference_id": reference_id},
        {"$push": {"messages": message}}
    )
    
    # Also store in chat_messages collection for efficient unread counting
    message_doc = {
        **message,
        "chat_type": "practice_attendees",
        "reference_id": reference_id,
        "timestamp": message["created_at"]
    }
    await db.chat_messages.insert_one(message_doc)
    
    # Notify other attendees
    for attendee in practice.get("attendees", []):
        if attendee["user_id"] != user.user_id and attendee["status"] == "going":
            await create_notification(
                attendee["user_id"],
                "chat",
                f"Practice Chat",
                f"{user.name}: {content[:50]}...",
                {"chat_type": "practice_attendees", "reference_id": reference_id}
            )
    
    return message

# Generic chat routes
@api_router.get("/chats/{chat_type}/{reference_id}")
async def get_chat(chat_type: str, reference_id: str, request: Request):
    user = await require_auth(request)
    
    chat = await db.chats.find_one(
        {"chat_type": chat_type, "reference_id": reference_id},
        {"_id": 0}
    )
    
    # Create chat if it doesn't exist (for league, interteam, etc.)
    if not chat:
        if chat_type == "league":
            # Verify user is in a team that's in this league
            league = await db.leagues.find_one({"league_id": reference_id}, {"_id": 0})
            if not league:
                raise HTTPException(status_code=404, detail="League not found")
            
            user_teams = await db.teams.find({"members.user_id": user.user_id}).to_list(20)
            user_team_ids = [t["team_id"] for t in user_teams]
            league_team_ids = [t["team_id"] for t in league.get("teams", [])]
            
            if not any(tid in league_team_ids for tid in user_team_ids):
                raise HTTPException(status_code=403, detail="You must be in a team within this league")
            
            chat = {
                "chat_id": generate_id("chat_"),
                "chat_type": "league",
                "reference_id": reference_id,
                "messages": []
            }
            await db.chats.insert_one(chat)
            chat.pop("_id", None)
            
        elif chat_type == "interteam":
            # Inter-team chat: reference_id format is "interteam_team_xxx_team_yyy"
            # Team IDs have format "team_xxx" so we need to parse carefully
            if not reference_id.startswith("interteam_"):
                raise HTTPException(status_code=400, detail="Invalid inter-team chat reference")
            
            # Remove "interteam_" prefix and split by "_team_" to handle team IDs with underscores
            remaining = reference_id[len("interteam_"):]  # e.g., "team_xxx_team_yyy"
            
            # Split on "_team_" pattern (but keep "team_" prefix for second ID)
            team_split = remaining.split("_team_")
            if len(team_split) != 2:
                raise HTTPException(status_code=400, detail="Invalid inter-team chat reference format")
            
            team_id_1 = team_split[0]  # Already has format "team_xxx" if first
            team_id_2 = "team_" + team_split[1]  # Add back "team_" prefix
            
            # Handle case where first part doesn't start with team_
            if not team_id_1.startswith("team_"):
                team_id_1 = "team_" + team_id_1
            
            # Verify both teams exist and are in the same league
            team1 = await db.teams.find_one({"team_id": team_id_1}, {"_id": 0})
            team2 = await db.teams.find_one({"team_id": team_id_2}, {"_id": 0})
            
            if not team1 or not team2:
                raise HTTPException(status_code=404, detail="One or both teams not found")
            
            if team1.get("league_id") != team2.get("league_id") or not team1.get("league_id"):
                raise HTTPException(status_code=403, detail="Teams must be in the same league")
            
            # Verify user is in one of these teams
            user_teams = await db.teams.find({"members.user_id": user.user_id}).to_list(20)
            user_team_ids = [t["team_id"] for t in user_teams]
            
            if team_id_1 not in user_team_ids and team_id_2 not in user_team_ids:
                raise HTTPException(status_code=403, detail="You must be in one of these teams to chat")
            
            chat = {
                "chat_id": generate_id("chat_"),
                "chat_type": "interteam",
                "reference_id": reference_id,
                "team_ids": [team_id_1, team_id_2],
                "messages": []
            }
            await db.chats.insert_one(chat)
            chat.pop("_id", None)
            
        elif chat_type == "team":
            # Team chat should exist (created with team), but create if missing
            team = await db.teams.find_one({"team_id": reference_id}, {"_id": 0})
            if not team:
                raise HTTPException(status_code=404, detail="Team not found")
            
            # Verify user is a member
            is_member = any(m["user_id"] == user.user_id for m in team.get("members", []))
            if not is_member:
                raise HTTPException(status_code=403, detail="You must be a team member")
            
            chat = {
                "chat_id": generate_id("chat_"),
                "chat_type": "team",
                "reference_id": reference_id,
                "messages": []
            }
            await db.chats.insert_one(chat)
            chat.pop("_id", None)
        else:
            raise HTTPException(status_code=404, detail="Chat not found")
    
    return chat

@api_router.post("/chats/{chat_type}/{reference_id}/messages")
async def send_chat_message(chat_type: str, reference_id: str, request: Request):
    user = await require_auth(request)
    body = await request.json()
    content = body.get("content")
    
    if not content or not content.strip():
        raise HTTPException(status_code=400, detail="Message content required")
    
    chat = await db.chats.find_one(
        {"chat_type": chat_type, "reference_id": reference_id},
        {"_id": 0}
    )
    
    # Create chat if it doesn't exist (for league, interteam, etc.)
    if not chat:
        # Validate user has access to create this chat type
        if chat_type == "league":
            # Verify user is in a team that's in this league
            league = await db.leagues.find_one({"league_id": reference_id}, {"_id": 0})
            if not league:
                raise HTTPException(status_code=404, detail="League not found")
            
            user_teams = await db.teams.find({"members.user_id": user.user_id}).to_list(20)
            user_team_ids = [t["team_id"] for t in user_teams]
            league_team_ids = [t["team_id"] for t in league.get("teams", [])]
            
            if not any(tid in league_team_ids for tid in user_team_ids):
                raise HTTPException(status_code=403, detail="You must be in a team within this league to chat")
            
            # Create the league chat
            chat = {
                "chat_id": generate_id("chat_"),
                "chat_type": "league",
                "reference_id": reference_id,
                "messages": []
            }
            await db.chats.insert_one(chat)
            chat.pop("_id", None)
            
        elif chat_type == "interteam":
            # Inter-team chat: reference_id format is "interteam_team_xxx_team_yyy"
            # Team IDs have format "team_xxx" so we need to parse carefully
            if not reference_id.startswith("interteam_"):
                raise HTTPException(status_code=400, detail="Invalid inter-team chat reference")
            
            # Remove "interteam_" prefix and split by "_team_" to handle team IDs with underscores
            remaining = reference_id[len("interteam_"):]  # e.g., "team_xxx_team_yyy"
            
            # Split on "_team_" pattern (but keep "team_" prefix for second ID)
            team_split = remaining.split("_team_")
            if len(team_split) != 2:
                raise HTTPException(status_code=400, detail="Invalid inter-team chat reference format")
            
            team_id_1 = team_split[0]  # Already has format "team_xxx" if first
            team_id_2 = "team_" + team_split[1]  # Add back "team_" prefix
            
            # Handle case where first part doesn't start with team_
            if not team_id_1.startswith("team_"):
                team_id_1 = "team_" + team_id_1  # Handle team IDs with underscores
            
            # Verify both teams exist and are in the same league
            team1 = await db.teams.find_one({"team_id": team_id_1}, {"_id": 0})
            team2 = await db.teams.find_one({"team_id": team_id_2}, {"_id": 0})
            
            if not team1 or not team2:
                raise HTTPException(status_code=404, detail="One or both teams not found")
            
            if team1.get("league_id") != team2.get("league_id") or not team1.get("league_id"):
                raise HTTPException(status_code=403, detail="Teams must be in the same league")
            
            # Verify user is in one of these teams
            user_teams = await db.teams.find({"members.user_id": user.user_id}).to_list(20)
            user_team_ids = [t["team_id"] for t in user_teams]
            
            if team_id_1 not in user_team_ids and team_id_2 not in user_team_ids:
                raise HTTPException(status_code=403, detail="You must be in one of these teams to chat")
            
            # Create the inter-team chat
            chat = {
                "chat_id": generate_id("chat_"),
                "chat_type": "interteam",
                "reference_id": reference_id,
                "team_ids": [team_id_1, team_id_2],
                "messages": []
            }
            await db.chats.insert_one(chat)
            chat.pop("_id", None)
            
        elif chat_type == "team":
            # Team chat should exist (created with team), but create if missing
            team = await db.teams.find_one({"team_id": reference_id}, {"_id": 0})
            if not team:
                raise HTTPException(status_code=404, detail="Team not found")
            
            # Verify user is a member
            is_member = any(m["user_id"] == user.user_id for m in team.get("members", []))
            if not is_member:
                raise HTTPException(status_code=403, detail="You must be a team member to chat")
            
            chat = {
                "chat_id": generate_id("chat_"),
                "chat_type": "team",
                "reference_id": reference_id,
                "messages": []
            }
            await db.chats.insert_one(chat)
            chat.pop("_id", None)
        else:
            raise HTTPException(status_code=404, detail="Chat not found")
    
    # Get user's picture
    user_doc = await db.users.find_one({"user_id": user.user_id}, {"_id": 0})
    sender_picture = user_doc.get("picture") if user_doc else None
    
    message = {
        "message_id": generate_id("msg_"),
        "chat_id": chat["chat_id"],
        "sender_id": user.user_id,
        "sender_name": user.name,
        "sender_picture": sender_picture,
        "content": content,
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.chats.update_one(
        {"chat_id": chat["chat_id"]},
        {"$push": {"messages": message}}
    )
    
    # Also store in chat_messages collection for efficient unread counting
    message_doc = {
        **message,
        "chat_type": chat_type,
        "reference_id": reference_id,
        "timestamp": message["created_at"]
    }
    await db.chat_messages.insert_one(message_doc)
    
    # Notify relevant users
    if chat_type == "team":
        team = await db.teams.find_one({"team_id": reference_id}, {"_id": 0})
        if team:
            for member in team.get("members", []):
                if member["user_id"] != user.user_id:
                    await notify_user(
                        member["user_id"],
                        "chat_message",
                        f"New message in {team['name']}",
                        f"{user.name}: {content[:50]}{'...' if len(content) > 50 else ''}",
                        {"chat_type": chat_type, "reference_id": reference_id}
                    )
    elif chat_type == "league":
        # Notify all users in the league - batch query to avoid N+1
        league = await db.leagues.find_one({"league_id": reference_id}, {"_id": 0})
        if league:
            team_ids = [t["team_id"] for t in league.get("teams", [])]
            teams = await db.teams.find({"team_id": {"$in": team_ids}}, {"_id": 0}).to_list(len(team_ids) if team_ids else 1)
            for team in teams:
                for member in team.get("members", []):
                    if member["user_id"] != user.user_id:
                        await notify_user(
                            member["user_id"],
                            "chat_message",
                            f"New message in {league['name']} league",
                            f"{user.name}: {content[:50]}{'...' if len(content) > 50 else ''}",
                            {"chat_type": chat_type, "reference_id": reference_id, "league_id": reference_id}
                        )
    elif chat_type == "interteam":
        # Notify users in both teams - batch query to avoid N+1
        if reference_id.startswith("interteam_"):
            # Remove "interteam_" prefix and split by "_team_" to handle team IDs with underscores
            remaining = reference_id[len("interteam_"):]  # e.g., "team_xxx_team_yyy"
            
            # Split on "_team_" pattern (but keep "team_" prefix for second ID)
            team_split = remaining.split("_team_")
            if len(team_split) == 2:
                team_id_1 = team_split[0]  # Already has format "team_xxx" if first
                team_id_2 = "team_" + team_split[1]  # Add back "team_" prefix
                
                # Handle case where first part doesn't start with team_
                if not team_id_1.startswith("team_"):
                    team_id_1 = "team_" + team_id_1
                
                # Batch query for both teams
                teams = await db.teams.find({"team_id": {"$in": [team_id_1, team_id_2]}}, {"_id": 0}).to_list(2)
                for team in teams:
                    for member in team.get("members", []):
                        if member["user_id"] != user.user_id:
                            await notify_user(
                                member["user_id"],
                                "chat_message",
                                f"New message from {user.name}",
                                f"{content[:50]}{'...' if len(content) > 50 else ''}",
                                {"chat_type": chat_type, "reference_id": reference_id}
                            )
    
    return message

@api_router.delete("/chats/{chat_type}/{reference_id}/messages")
async def clear_chat_messages(chat_type: str, reference_id: str, request: Request):
    user = await require_auth(request)
    
    # Delete messages for this chat
    await db.chat_messages.delete_many({
        "chat_type": chat_type,
        "reference_id": reference_id
    })
    
    # Also reset messages in the chat collection
    await db.chats.update_one(
        {"chat_type": chat_type, "reference_id": reference_id},
        {"$set": {"messages": []}}
    )
    
    return {"message": "Chat cleared"}

@api_router.post("/chats/{chat_type}/{reference_id}/mark-read")
async def mark_chat_read(chat_type: str, reference_id: str, request: Request):
    """Mark a chat as read for the current user"""
    user = await require_auth(request)
    
    chat_key = f"{chat_type}:{reference_id}"
    
    await db.chat_reads.update_one(
        {"user_id": user.user_id, "chat_key": chat_key},
        {"$set": {
            "user_id": user.user_id,
            "chat_key": chat_key,
            "chat_type": chat_type,
            "reference_id": reference_id,
            "last_read_at": datetime.now(timezone.utc)
        }},
        upsert=True
    )
    
    return {"message": "Chat marked as read"}

@api_router.get("/chats/unread-counts")
async def get_unread_chat_counts(request: Request):
    """Get unread message counts for all user's chats"""
    user = await require_auth(request)
    
    # Get user's teams to determine which chats they have access to
    teams = await db.teams.find(
        {"members.user_id": user.user_id},
        {"_id": 0, "team_id": 1, "league_id": 1}
    ).to_list(50)
    
    team_ids = [t["team_id"] for t in teams]
    league_ids = [t["league_id"] for t in teams if t.get("league_id")]
    
    # Get user's last read times
    read_records = await db.chat_reads.find(
        {"user_id": user.user_id},
        {"_id": 0, "chat_key": 1, "last_read_at": 1}
    ).to_list(500)
    
    last_read_map = {r["chat_key"]: r["last_read_at"] for r in read_records}
    
    unread_counts = {}
    total_unread = 0
    
    # Check team chats
    for team_id in team_ids:
        chat_key = f"team:{team_id}"
        last_read = last_read_map.get(chat_key)
        
        query = {"chat_type": "team", "reference_id": team_id, "sender_id": {"$ne": user.user_id}}
        if last_read:
            query["timestamp"] = {"$gt": last_read}
        
        count = await db.chat_messages.count_documents(query)
        if count > 0:
            unread_counts[chat_key] = count
            total_unread += count
    
    # Check league chats
    for league_id in league_ids:
        chat_key = f"league:{league_id}"
        last_read = last_read_map.get(chat_key)
        
        query = {"chat_type": "league", "reference_id": league_id, "sender_id": {"$ne": user.user_id}}
        if last_read:
            query["timestamp"] = {"$gt": last_read}
        
        count = await db.chat_messages.count_documents(query)
        if count > 0:
            unread_counts[chat_key] = count
            total_unread += count
    
    # Check DM chats
    dm_chats = await db.chats.find(
        {"chat_type": "dm", "participants": user.user_id},
        {"_id": 0, "reference_id": 1}
    ).to_list(100)
    
    for dm in dm_chats:
        ref_id = dm["reference_id"]
        chat_key = f"dm:{ref_id}"
        last_read = last_read_map.get(chat_key)
        
        query = {"chat_type": "dm", "reference_id": ref_id, "sender_id": {"$ne": user.user_id}}
        if last_read:
            query["timestamp"] = {"$gt": last_read}
        
        count = await db.chat_messages.count_documents(query)
        if count > 0:
            unread_counts[chat_key] = count
            total_unread += count
    
    # Check practice chats
    practices = await db.practices.find(
        {"attendees.user_id": user.user_id},
        {"_id": 0, "practice_id": 1}
    ).to_list(100)
    
    for practice in practices:
        prac_id = practice["practice_id"]
        chat_key = f"practice:{prac_id}"
        last_read = last_read_map.get(chat_key)
        
        query = {"chat_type": "practice", "reference_id": prac_id, "sender_id": {"$ne": user.user_id}}
        if last_read:
            query["timestamp"] = {"$gt": last_read}
        
        count = await db.chat_messages.count_documents(query)
        if count > 0:
            unread_counts[chat_key] = count
            total_unread += count
    
    return {
        "total_unread": total_unread,
        "counts": unread_counts
    }

# ==================== LEAGUE ROUTES ====================

@api_router.post("/leagues")
async def create_league(request: Request):
    user = await require_auth(request)
    body = await request.json()
    name = body.get("name")
    team_id = body.get("team_id")
    
    if not name:
        raise HTTPException(status_code=400, detail="League name required")
    
    # User must be admin of at least one team
    if team_id:
        # Use specific team if provided
        team = await db.teams.find_one(
            {"team_id": team_id, "members": {"$elemMatch": {"user_id": user.user_id, "is_admin": True}}},
            {"_id": 0}
        )
    else:
        # Fall back to first team where user is admin
        team = await db.teams.find_one(
            {"members": {"$elemMatch": {"user_id": user.user_id, "is_admin": True}}},
            {"_id": 0}
        )
    
    if not team:
        raise HTTPException(status_code=403, detail="Must be a team admin to create league")
    
    # Check team not already in a league
    if team.get("league_id"):
        raise HTTPException(status_code=400, detail="Team is already in a league")
    
    league_id = generate_id("league_")
    invite_code = generate_invite_code()
    
    league = {
        "league_id": league_id,
        "name": name,
        "invite_code": invite_code,
        "manager_id": user.user_id,
        "manager_user_ids": [user.user_id],
        "created_at": datetime.now(timezone.utc),
        "teams": [{
            "team_id": team["team_id"],
            "team_name": team["name"],
            "joined_at": datetime.now(timezone.utc),
            "wins": 0,
            "losses": 0,
            "points_for": 0,
            "points_against": 0
        }],
        "active_season_id": None
    }
    
    await db.leagues.insert_one(league)
    
    # Update team with league_id
    await db.teams.update_one(
        {"team_id": team["team_id"]},
        {"$set": {"league_id": league_id}}
    )
    
    # Remove _id before returning
    league.pop("_id", None)
    return league

@api_router.get("/leagues")
async def get_user_leagues(request: Request):
    user = await require_auth(request)
    
    # Get ALL teams user is a member of (not just admin)
    teams = await db.teams.find(
        {"members.user_id": user.user_id},
        {"_id": 0, "team_id": 1, "league_id": 1}
    ).to_list(100)
    
    league_ids = list(set([t["league_id"] for t in teams if t.get("league_id")]))
    
    if not league_ids:
        return []
    
    leagues = await db.leagues.find(
        {"league_id": {"$in": league_ids}},
        {"_id": 0}
    ).to_list(100)
    
    return leagues

@api_router.get("/leagues/{league_id}")
async def get_league(league_id: str, request: Request):
    user = await require_auth(request)
    
    league = await db.leagues.find_one({"league_id": league_id}, {"_id": 0})
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    
    return league

@api_router.get("/leagues/{league_id}/managers")
async def get_league_managers(league_id: str, request: Request):
    """Get names of league managers"""
    user = await require_auth(request)
    
    league = await db.leagues.find_one({"league_id": league_id}, {"_id": 0})
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    
    manager_ids = league.get("manager_user_ids", [])
    
    # Batch query to avoid N+1
    user_docs = await db.users.find(
        {"user_id": {"$in": manager_ids}},
        {"_id": 0, "name": 1, "user_id": 1}
    ).to_list(len(manager_ids) if manager_ids else 1)
    
    managers = [{"user_id": u["user_id"], "name": u["name"]} for u in user_docs]
    
    return managers

@api_router.delete("/leagues/{league_id}")
async def delete_league(league_id: str, request: Request):
    """Permanently delete a league and all associated data (manager only)"""
    user = await require_auth(request)
    
    league = await db.leagues.find_one({"league_id": league_id}, {"_id": 0})
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    
    # Only managers can delete leagues
    if user.user_id not in league.get("manager_user_ids", []):
        raise HTTPException(status_code=403, detail="Only league managers can delete the league")
    
    # Delete all seasons associated with this league
    await db.seasons.delete_many({"league_id": league_id})
    
    # Delete all matches associated with this league
    await db.matches.delete_many({"league_id": league_id})
    
    # Delete all chats associated with this league
    await db.chats.delete_many({"chat_type": "league", "reference_id": league_id})
    await db.chat_messages.delete_many({"chat_type": "league", "reference_id": league_id})
    
    # Delete all saved venues for this league
    await db.venues.delete_many({"league_id": league_id})
    
    # Delete league join requests
    await db.league_join_requests.delete_many({"league_id": league_id})
    
    # Remove league_id from teams
    await db.teams.update_many(
        {"league_id": league_id},
        {"$set": {"league_id": None}}
    )
    
    # Delete notifications related to this league
    await db.notifications.delete_many({"data.league_id": league_id})
    
    # Finally delete the league
    await db.leagues.delete_one({"league_id": league_id})
    
    return {"message": f"League '{league['name']}' has been permanently deleted"}

@api_router.post("/leagues/{league_id}/seasons/{season_id}/archive")
async def archive_season(league_id: str, season_id: str, request: Request):
    """Archive a season (keeps data, marks as completed)"""
    user = await require_auth(request)
    
    league = await db.leagues.find_one({"league_id": league_id}, {"_id": 0})
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    
    if user.user_id not in league.get("manager_user_ids", []):
        raise HTTPException(status_code=403, detail="Manager access required")
    
    season = await db.seasons.find_one({"season_id": season_id, "league_id": league_id}, {"_id": 0})
    if not season:
        raise HTTPException(status_code=404, detail="Season not found")
    
    # Archive the season (keeps data)
    await db.seasons.update_one(
        {"season_id": season_id},
        {"$set": {"status": "archived"}}
    )
    
    # Clear active season from league if this was the active one
    if league.get("active_season_id") == season_id:
        # Reset team standings when archiving the active season
        reset_teams = []
        for team in league.get("teams", []):
            reset_teams.append({
                **team,
                "wins": 0,
                "losses": 0,
                "points_for": 0,
                "points_against": 0
            })
        
        await db.leagues.update_one(
            {"league_id": league_id},
            {"$set": {"active_season_id": None, "teams": reset_teams}}
        )
    
    return {"message": "Season archived successfully"}

@api_router.post("/leagues/join-request")
async def request_join_league(request: Request):
    user = await require_auth(request)
    body = await request.json()
    invite_code = body.get("invite_code")
    team_id = body.get("team_id")
    
    if not invite_code or not team_id:
        raise HTTPException(status_code=400, detail="Invite code and team_id required")
    
    # Check user is admin of team
    team = await db.teams.find_one({"team_id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    
    is_admin = any(m["user_id"] == user.user_id and m.get("is_admin") for m in team.get("members", []))
    if not is_admin:
        raise HTTPException(status_code=403, detail="Must be team admin")
    
    # Check team not already in a league
    if team.get("league_id"):
        raise HTTPException(status_code=400, detail="Team already in a league")
    
    league = await db.leagues.find_one({"invite_code": invite_code}, {"_id": 0})
    if not league:
        raise HTTPException(status_code=404, detail="Invalid invite code")
    
    # Check for existing request
    existing = await db.league_join_requests.find_one({
        "league_id": league["league_id"],
        "team_id": team_id,
        "status": "pending"
    })
    if existing:
        raise HTTPException(status_code=400, detail="Request already pending")
    
    join_request = {
        "request_id": generate_id("lreq_"),
        "league_id": league["league_id"],
        "team_id": team_id,
        "team_name": team["name"],
        "admin_user_id": user.user_id,
        "status": "pending",
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.league_join_requests.insert_one(join_request)
    
    # Notify league managers
    for manager_id in league.get("manager_user_ids", []):
        await create_notification(
            manager_id,
            "league_join",
            "League Join Request",
            f"{team['name']} wants to join {league['name']}",
            {"league_id": league["league_id"], "request_id": join_request["request_id"]}
        )
    
    return {"message": "Join request sent", "league_name": league["name"]}

@api_router.get("/leagues/{league_id}/join-requests")
async def get_league_join_requests(league_id: str, request: Request):
    user = await require_auth(request)
    
    league = await db.leagues.find_one({"league_id": league_id}, {"_id": 0})
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    
    if user.user_id not in league.get("manager_user_ids", []):
        raise HTTPException(status_code=403, detail="Manager access required")
    
    requests = await db.league_join_requests.find(
        {"league_id": league_id, "status": "pending"},
        {"_id": 0}
    ).to_list(100)
    
    return requests

@api_router.post("/leagues/{league_id}/join-requests/{request_id}/respond")
async def respond_league_join_request(league_id: str, request_id: str, request: Request):
    user = await require_auth(request)
    body = await request.json()
    action = body.get("action")
    
    if action not in ["approve", "deny"]:
        raise HTTPException(status_code=400, detail="Invalid action")
    
    league = await db.leagues.find_one({"league_id": league_id}, {"_id": 0})
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    
    if user.user_id not in league.get("manager_user_ids", []):
        raise HTTPException(status_code=403, detail="Manager access required")
    
    join_request = await db.league_join_requests.find_one(
        {"request_id": request_id, "status": "pending"},
        {"_id": 0}
    )
    if not join_request:
        raise HTTPException(status_code=404, detail="Request not found")
    
    if action == "approve":
        team = await db.teams.find_one({"team_id": join_request["team_id"]}, {"_id": 0})
        
        # Add team to league
        new_team = {
            "team_id": team["team_id"],
            "team_name": team["name"],
            "joined_at": datetime.now(timezone.utc),
            "wins": 0,
            "losses": 0,
            "points_for": 0,
            "points_against": 0
        }
        
        await db.leagues.update_one(
            {"league_id": league_id},
            {"$push": {"teams": new_team}}
        )
        
        # Update team with league_id
        await db.teams.update_one(
            {"team_id": team["team_id"]},
            {"$set": {"league_id": league_id}}
        )
        
        await create_notification(
            join_request["admin_user_id"],
            "league_join",
            "League Request Approved",
            f"{team['name']} has joined {league['name']}",
            {"league_id": league_id}
        )
    else:
        await create_notification(
            join_request["admin_user_id"],
            "league_join",
            "League Request Denied",
            f"Request to join {league['name']} was denied",
            {"league_id": league_id}
        )
    
    await db.league_join_requests.update_one(
        {"request_id": request_id},
        {"$set": {"status": "approved" if action == "approve" else "denied"}}
    )
    
    return {"message": f"Request {action}d"}

@api_router.delete("/leagues/{league_id}/teams/{team_id}")
async def remove_team_from_league(league_id: str, team_id: str, request: Request):
    """League manager removes a team from the league"""
    user = await require_auth(request)
    
    league = await db.leagues.find_one({"league_id": league_id}, {"_id": 0})
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    
    if user.user_id not in league.get("manager_user_ids", []):
        raise HTTPException(status_code=403, detail="Manager access required")
    
    # Check team is in the league
    team_in_league = any(t["team_id"] == team_id for t in league.get("teams", []))
    if not team_in_league:
        raise HTTPException(status_code=404, detail="Team not in league")
    
    # Remove team from league
    await db.leagues.update_one(
        {"league_id": league_id},
        {"$pull": {"teams": {"team_id": team_id}}}
    )
    
    # Clear team's league_id
    await db.teams.update_one(
        {"team_id": team_id},
        {"$set": {"league_id": None}}
    )
    
    # Notify team admins
    team = await db.teams.find_one({"team_id": team_id}, {"_id": 0})
    if team:
        for member in team.get("members", []):
            if member.get("is_admin"):
                await create_notification(
                    member["user_id"],
                    "league_join",
                    "Removed from League",
                    f"Your team has been removed from {league['name']}",
                    {"league_id": league_id}
                )
    
    return {"message": "Team removed from league"}

@api_router.post("/leagues/{league_id}/withdraw")
async def withdraw_team_from_league(league_id: str, request: Request):
    """Team admin withdraws their team from a league"""
    user = await require_auth(request)
    body = await request.json()
    team_id = body.get("team_id")
    
    if not team_id:
        raise HTTPException(status_code=400, detail="team_id required")
    
    # Check user is team admin
    team = await db.teams.find_one({"team_id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    
    is_admin = any(m["user_id"] == user.user_id and m.get("is_admin") for m in team.get("members", []))
    if not is_admin:
        raise HTTPException(status_code=403, detail="Team admin access required")
    
    # Check team is in the specified league
    league = await db.leagues.find_one({"league_id": league_id}, {"_id": 0})
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    
    team_in_league = any(t["team_id"] == team_id for t in league.get("teams", []))
    if not team_in_league:
        raise HTTPException(status_code=400, detail="Team not in this league")
    
    # Remove team from league
    await db.leagues.update_one(
        {"league_id": league_id},
        {"$pull": {"teams": {"team_id": team_id}}}
    )
    
    # Clear team's league_id
    await db.teams.update_one(
        {"team_id": team_id},
        {"$set": {"league_id": None}}
    )
    
    # Notify league managers
    for manager_id in league.get("manager_user_ids", []):
        await create_notification(
            manager_id,
            "league_join",
            "Team Withdrew",
            f"{team['name']} has withdrawn from the league",
            {"league_id": league_id}
        )
    
    return {"message": "Team withdrawn from league"}

@api_router.put("/leagues/{league_id}/managers/{user_id}")
async def update_league_manager(league_id: str, user_id: str, request: Request):
    """Add or remove a league manager"""
    current_user = await require_auth(request)
    body = await request.json()
    is_manager = body.get("is_manager", False)
    
    league = await db.leagues.find_one({"league_id": league_id}, {"_id": 0})
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    
    if current_user.user_id not in league.get("manager_user_ids", []):
        raise HTTPException(status_code=403, detail="Manager access required")
    
    # Check the target user is an admin of a team in the league
    target_is_team_admin = False
    for team_info in league.get("teams", []):
        team = await db.teams.find_one({"team_id": team_info["team_id"]}, {"_id": 0})
        if team:
            is_admin = any(m["user_id"] == user_id and m.get("is_admin") for m in team.get("members", []))
            if is_admin:
                target_is_team_admin = True
                break
    
    if not target_is_team_admin and is_manager:
        raise HTTPException(status_code=400, detail="User must be a team admin to become a league manager")
    
    # Prevent removing the last manager
    current_managers = league.get("manager_user_ids", [])
    if not is_manager and user_id in current_managers and len(current_managers) <= 1:
        raise HTTPException(status_code=400, detail="Cannot remove the last manager. Assign another manager first.")
    
    if is_manager:
        if user_id not in current_managers:
            await db.leagues.update_one(
                {"league_id": league_id},
                {"$addToSet": {"manager_user_ids": user_id}}
            )
    else:
        await db.leagues.update_one(
            {"league_id": league_id},
            {"$pull": {"manager_user_ids": user_id}}
        )
    
    # Notify the user
    if user_id != current_user.user_id:
        await create_notification(
            user_id,
            "league",
            "League Manager Status Changed",
            f"You are now {'a manager' if is_manager else 'no longer a manager'} of {league['name']}",
            {"league_id": league_id}
        )
    
    return {"message": "Manager status updated"}

@api_router.delete("/leagues/{league_id}/seasons/{season_id}")
async def delete_season(league_id: str, season_id: str, request: Request):
    """Permanently delete a season and all its matches"""
    user = await require_auth(request)
    
    league = await db.leagues.find_one({"league_id": league_id}, {"_id": 0})
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    
    if user.user_id not in league.get("manager_user_ids", []):
        raise HTTPException(status_code=403, detail="Manager access required")
    
    season = await db.seasons.find_one({"season_id": season_id, "league_id": league_id}, {"_id": 0})
    if not season:
        raise HTTPException(status_code=404, detail="Season not found")
    
    # Clear active season from league if this was the active one
    if league.get("active_season_id") == season_id:
        # Reset team standings when deleting the active season
        reset_teams = []
        for team in league.get("teams", []):
            reset_teams.append({
                **team,
                "wins": 0,
                "losses": 0,
                "points_for": 0,
                "points_against": 0
            })
        
        await db.leagues.update_one(
            {"league_id": league_id},
            {"$set": {"active_season_id": None, "teams": reset_teams}}
        )
    
    # Delete all matches in the season
    await db.matches.delete_many({"season_id": season_id})
    
    # Delete the season
    await db.seasons.delete_one({"season_id": season_id})
    
    return {"message": "Season deleted permanently"}

# ==================== SEASON ROUTES ====================

@api_router.post("/leagues/{league_id}/seasons")
async def create_season(league_id: str, season_data: SeasonCreate, request: Request):
    user = await require_auth(request)
    
    league = await db.leagues.find_one({"league_id": league_id}, {"_id": 0})
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    
    if user.user_id not in league.get("manager_user_ids", []):
        raise HTTPException(status_code=403, detail="Manager access required")
    
    # Check no active season
    if league.get("active_season_id"):
        raise HTTPException(status_code=400, detail="Archive current season first")
    
    # Require at least 2 teams
    teams = league.get("teams", [])
    if len(teams) < 2:
        raise HTTPException(status_code=400, detail="Need at least 2 teams to create a season")
    
    season_id = generate_id("season_")
    
    season = {
        "season_id": season_id,
        "league_id": league_id,
        "name": season_data.name,
        "scoring_type": season_data.scoring_type,  # "set_based" or "head_to_head"
        "doubles_per_match": season_data.doubles_per_match,
        "singles_per_match": season_data.singles_per_match,
        "points_to_win": season_data.points_to_win,
        "sets_to_win": season_data.sets_to_win,
        "status": "active",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "matches": []
    }
    
    # Generate matches based on round robin or num_matches
    teams = league.get("teams", [])
    matches = []
    
    if season_data.rounds_robin and len(teams) > 1:
        for round_num in range(season_data.rounds_robin):
            for i, home_team in enumerate(teams):
                for away_team in teams[i+1:]:
                    match_id = generate_id("match_")
                    match = {
                        "match_id": match_id,
                        "season_id": season_id,
                        "league_id": league_id,
                        "home_team_id": home_team["team_id"],
                        "away_team_id": away_team["team_id"],
                        "home_team_name": home_team["team_name"],
                        "away_team_name": away_team["team_name"],
                        "date": None,
                        "time": None,
                        "location": None,
                        "status": "scheduled",
                        "home_availability": [],
                        "away_availability": [],
                        "home_assignments": [],
                        "away_assignments": [],
                        "games": [],
                        "home_final_score": 0,
                        "away_final_score": 0,
                        "winner_team_id": None,
                        "score_submitted_by": None,
                        "score_confirmed": False
                    }
                    matches.append(match)
    
    if matches:
        # Insert copies to prevent MongoDB modifying original dicts
        import copy
        await db.matches.insert_many([copy.deepcopy(m) for m in matches])
        season["matches"] = [m["match_id"] for m in matches]
    
    # Insert copy to prevent MongoDB adding _id to our dict
    import copy
    await db.seasons.insert_one(copy.deepcopy(season))
    
    # Update league with active season
    await db.leagues.update_one(
        {"league_id": league_id},
        {"$set": {"active_season_id": season_id}}
    )
    
    return season

@api_router.get("/leagues/{league_id}/seasons")
async def get_league_seasons(league_id: str, request: Request):
    user = await require_auth(request)
    
    seasons = await db.seasons.find(
        {"league_id": league_id},
        {"_id": 0}
    ).to_list(100)
    
    return seasons

@api_router.post("/seasons/{season_id}/archive")
async def archive_season(season_id: str, request: Request):
    user = await require_auth(request)
    
    season = await db.seasons.find_one({"season_id": season_id}, {"_id": 0})
    if not season:
        raise HTTPException(status_code=404, detail="Season not found")
    
    league = await db.leagues.find_one({"league_id": season["league_id"]}, {"_id": 0})
    if user.user_id not in league.get("manager_user_ids", []):
        raise HTTPException(status_code=403, detail="Manager access required")
    
    await db.seasons.update_one(
        {"season_id": season_id},
        {"$set": {"status": "archived"}}
    )
    
    await db.leagues.update_one(
        {"league_id": season["league_id"]},
        {"$set": {"active_season_id": None}}
    )
    
    return {"message": "Season archived"}

# ==================== MATCH ROUTES ====================

@api_router.get("/seasons/{season_id}/matches")
async def get_season_matches(season_id: str, request: Request):
    user = await require_auth(request)
    
    matches = await db.matches.find(
        {"season_id": season_id},
        {"_id": 0}
    ).to_list(200)
    
    return matches

@api_router.get("/teams/{team_id}/match-history")
async def get_team_match_history(team_id: str, season_id: Optional[str] = None, request: Request = None):
    """Get match history for a specific team, optionally filtered by season"""
    user = await require_auth(request)
    
    # Build the query - find all completed matches where this team participated
    query = {
        "$or": [
            {"home_team_id": team_id},
            {"away_team_id": team_id}
        ],
        "status": "confirmed"  # Only return completed/confirmed matches
    }
    
    if season_id:
        query["season_id"] = season_id
    
    matches = await db.matches.find(query, {"_id": 0}).sort("date", -1).to_list(100)
    
    # Get team info for names
    all_team_ids = set()
    for m in matches:
        all_team_ids.add(m.get("home_team_id"))
        all_team_ids.add(m.get("away_team_id"))
    
    teams_data = await db.teams.find(
        {"team_id": {"$in": list(all_team_ids)}},
        {"team_id": 1, "name": 1}
    ).to_list(50)
    team_names = {t["team_id"]: t["name"] for t in teams_data}
    
    # Format the response
    history = []
    for match in matches:
        is_home = match.get("home_team_id") == team_id
        opponent_id = match.get("away_team_id") if is_home else match.get("home_team_id")
        
        team_score = match.get("home_final_score", 0) if is_home else match.get("away_final_score", 0)
        opponent_score = match.get("away_final_score", 0) if is_home else match.get("home_final_score", 0)
        
        # Determine result
        if team_score > opponent_score:
            result = "W"
        elif team_score < opponent_score:
            result = "L"
        else:
            result = "T"  # Tie
        
        history.append({
            "match_id": match.get("match_id"),
            "date": match.get("date"),
            "time": match.get("time"),
            "opponent_id": opponent_id,
            "opponent_name": team_names.get(opponent_id, "Unknown Team"),
            "team_score": team_score,
            "opponent_score": opponent_score,
            "result": result,
            "location": match.get("location"),
            "location_name": match.get("location_name"),
            "season_id": match.get("season_id")
        })
    
    return history

@api_router.get("/matches/pending-availability")
async def get_matches_pending_availability(request: Request):
    """Get all scheduled matches where user can set/update availability (up until event time)"""
    user = await require_auth(request)
    
    # Get all teams user is a member of
    user_teams = await db.teams.find({"members.user_id": user.user_id}).to_list(20)
    team_ids = [t["team_id"] for t in user_teams]
    
    # Get current time for filtering
    now = datetime.now(timezone.utc)
    
    # Find matches where user's team is involved and match is scheduled (not yet completed/confirmed)
    pending_matches = []
    
    all_matches = await db.matches.find({
        "$or": [
            {"home_team_id": {"$in": team_ids}},
            {"away_team_id": {"$in": team_ids}}
        ],
        "date": {"$exists": True, "$ne": None},
        "status": {"$in": ["scheduled", "pending_confirmation"]}
    }, {"_id": 0}).to_list(50)
    
    for match in all_matches:
        # Check if match date/time has passed
        match_date_str = match.get("date")
        match_time_str = match.get("time", "23:59")  # Default to end of day if no time
        
        if match_date_str:
            try:
                # Parse date and time
                match_datetime_str = f"{match_date_str} {match_time_str}"
                match_datetime = datetime.strptime(match_datetime_str, "%Y-%m-%d %H:%M")
                match_datetime = match_datetime.replace(tzinfo=timezone.utc)
                
                # Skip matches that have already started
                if match_datetime < now:
                    continue
            except:
                pass  # If parsing fails, include the match
        
        is_home = match["home_team_id"] in team_ids
        availabilities = match.get("home_availability" if is_home else "away_availability", [])
        assignments = match.get("home_assignments" if is_home else "away_assignments", [])
        
        # Get user's current availability (if set)
        user_availability = next((a for a in availabilities if a["user_id"] == user.user_id), None)
        
        # Check if user is assigned to this match
        user_assignment = next((a for a in assignments if a["user_id"] == user.user_id), None)
        
        # Skip matches where user is assigned and has already confirmed
        if user_assignment and user_assignment.get("confirmed"):
            continue
        
        # Include match with user's current availability and assignment status
        pending_matches.append({
            **match,
            "user_team_side": "home" if is_home else "away",
            "user_availability_status": user_availability.get("status") if user_availability else None,
            "user_is_assigned": user_assignment is not None,
            "user_assignment_confirmed": user_assignment.get("confirmed") if user_assignment else None
        })
    
    return pending_matches

@api_router.get("/matches/{match_id}/result")
async def get_match_result(match_id: str, request: Request):
    """Get detailed match result including player names for score display"""
    user = await require_auth(request)
    
    match = await db.matches.find_one({"match_id": match_id}, {"_id": 0})
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    
    # Get team rosters to resolve player names
    home_team = await db.teams.find_one({"team_id": match["home_team_id"]}, {"_id": 0})
    away_team = await db.teams.find_one({"team_id": match["away_team_id"]}, {"_id": 0})
    
    # Build player name lookup maps
    home_players_map = {}
    away_players_map = {}
    
    if home_team:
        for member in home_team.get("members", []):
            home_players_map[member["user_id"]] = {
                "name": member.get("name", "Unknown"),
                "picture": member.get("picture"),
                "dupr_rating": member.get("dupr_rating")
            }
    
    if away_team:
        for member in away_team.get("members", []):
            away_players_map[member["user_id"]] = {
                "name": member.get("name", "Unknown"),
                "picture": member.get("picture"),
                "dupr_rating": member.get("dupr_rating")
            }
    
    # Enrich games with player names
    enriched_games = []
    for game in match.get("games", []):
        # Normalize sets data - handle both {home, away} and {home_score, away_score} formats
        raw_sets = game.get("sets", [])
        normalized_sets = []
        for s in raw_sets:
            if isinstance(s, dict):
                # Check which format is used and normalize to {home, away}
                home_val = s.get("home") if "home" in s else s.get("home_score", 0)
                away_val = s.get("away") if "away" in s else s.get("away_score", 0)
                normalized_sets.append({"home": home_val, "away": away_val})
        
        enriched_game = {
            "game_id": game.get("game_id"),
            "game_type": game.get("game_type"),
            "home_score": game.get("home_score", 0),
            "away_score": game.get("away_score", 0),
            "sets": normalized_sets,
            "home_players": [],
            "away_players": []
        }
        
        # Resolve home player names
        for player_id in game.get("home_players", []):
            player_info = home_players_map.get(player_id, {"name": player_id, "picture": None})
            enriched_game["home_players"].append({
                "user_id": player_id,
                "name": player_info["name"],
                "picture": player_info.get("picture"),
                "dupr_rating": player_info.get("dupr_rating")
            })
        
        # Resolve away player names
        for player_id in game.get("away_players", []):
            player_info = away_players_map.get(player_id, {"name": player_id, "picture": None})
            enriched_game["away_players"].append({
                "user_id": player_id,
                "name": player_info["name"],
                "picture": player_info.get("picture"),
                "dupr_rating": player_info.get("dupr_rating")
            })
        
        enriched_games.append(enriched_game)
    
    # Get season info for context
    season = await db.seasons.find_one({"season_id": match.get("season_id")}, {"_id": 0})
    
    return {
        "match_id": match["match_id"],
        "home_team_id": match["home_team_id"],
        "away_team_id": match["away_team_id"],
        "home_team_name": match.get("home_team_name", "Home"),
        "away_team_name": match.get("away_team_name", "Away"),
        "date": match.get("date"),
        "time": match.get("time"),
        "location": match.get("location"),
        "status": match.get("status"),
        "home_final_score": match.get("home_final_score", 0),
        "away_final_score": match.get("away_final_score", 0),
        "winner_team_id": match.get("winner_team_id"),
        "score_confirmed": match.get("score_confirmed", False),
        "games": enriched_games,
        "season_name": season.get("name") if season else None,
        "sets_to_win": season.get("sets_to_win", 1) if season else 1,
        "points_to_win": season.get("points_to_win", 11) if season else 11
    }

@api_router.get("/matches/{match_id}")
async def get_match(match_id: str, request: Request):
    user = await require_auth(request)
    
    match = await db.matches.find_one({"match_id": match_id}, {"_id": 0})
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    
    return match

@api_router.put("/matches/{match_id}/schedule")
async def update_match_schedule(match_id: str, request: Request):
    user = await require_auth(request)
    body = await request.json()
    
    match = await db.matches.find_one({"match_id": match_id}, {"_id": 0})
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    
    league = await db.leagues.find_one({"league_id": match["league_id"]}, {"_id": 0})
    if user.user_id not in league.get("manager_user_ids", []):
        raise HTTPException(status_code=403, detail="Manager access required")
    
    update_data = {}
    if "date" in body:
        update_data["date"] = body["date"]
    if "time" in body:
        update_data["time"] = body["time"]
    if "location" in body:
        update_data["location"] = body["location"]
    if "location_name" in body:
        update_data["location_name"] = body["location_name"]
    if "location_address" in body:
        update_data["location_address"] = body["location_address"]
    
    if update_data:
        await db.matches.update_one(
            {"match_id": match_id},
            {"$set": update_data}
        )
        
        # Notify all members of both teams when a match is scheduled
        home_team = await db.teams.find_one({"team_id": match["home_team_id"]}, {"_id": 0})
        away_team = await db.teams.find_one({"team_id": match["away_team_id"]}, {"_id": 0})
        
        match_info = f"{match['home_team_name']} vs {match['away_team_name']}"
        date_info = body.get("date", match.get("date", "TBD"))
        time_info = body.get("time", match.get("time", ""))
        
        for team in [home_team, away_team]:
            if team:
                for member in team.get("members", []):
                    await notify_user(
                        member["user_id"],
                        "match_scheduled",
                        "Match Scheduled",
                        f"{match_info} on {date_info} {time_info}. Please update your availability.",
                        {"match_id": match_id, "action": "set_availability"}
                    )
    
    return {"message": "Schedule updated"}

@api_router.post("/matches/{match_id}/reschedule")
async def reschedule_match(match_id: str, request: Request):
    """Reschedule/postpone a match - resets all availabilities and assignments"""
    user = await require_auth(request)
    body = await request.json()
    
    match = await db.matches.find_one({"match_id": match_id}, {"_id": 0})
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    
    league = await db.leagues.find_one({"league_id": match["league_id"]}, {"_id": 0})
    if user.user_id not in league.get("manager_user_ids", []):
        raise HTTPException(status_code=403, detail="Manager access required")
    
    new_date = body.get("date")
    new_time = body.get("time")
    new_location = body.get("location", match.get("location"))
    reason = body.get("reason", "")
    
    # Update match with new schedule and reset availabilities/assignments
    update_data = {
        "date": new_date,
        "time": new_time,
        "location": new_location,
        "home_availability": [],
        "away_availability": [],
        "home_assignments": [],
        "away_assignments": [],
        "status": "scheduled",
        "rescheduled": True,
        "reschedule_reason": reason
    }
    
    await db.matches.update_one(
        {"match_id": match_id},
        {"$set": update_data}
    )
    
    # Notify all members of both teams about the reschedule
    home_team = await db.teams.find_one({"team_id": match["home_team_id"]}, {"_id": 0})
    away_team = await db.teams.find_one({"team_id": match["away_team_id"]}, {"_id": 0})
    
    match_info = f"{match['home_team_name']} vs {match['away_team_name']}"
    notification_body = f"{match_info} has been rescheduled to {new_date} {new_time}."
    if reason:
        notification_body += f" Reason: {reason}"
    notification_body += " Please update your availability."
    
    for team in [home_team, away_team]:
        if team:
            for member in team.get("members", []):
                await create_notification(
                    member["user_id"],
                    "match_assignment",
                    "Match Rescheduled",
                    notification_body,
                    {"match_id": match_id, "action": "set_availability", "rescheduled": True}
                )
    
    return {"message": "Match rescheduled successfully"}

@api_router.post("/matches/{match_id}/availability")
async def update_match_availability(match_id: str, request: Request):
    user = await require_auth(request)
    body = await request.json()
    status = body.get("status")  # available, maybe, unavailable
    
    if status not in ["available", "maybe", "unavailable"]:
        raise HTTPException(status_code=400, detail="Invalid status")
    
    match = await db.matches.find_one({"match_id": match_id}, {"_id": 0})
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    
    # Determine which team user belongs to
    home_team = await db.teams.find_one({"team_id": match["home_team_id"]}, {"_id": 0})
    away_team = await db.teams.find_one({"team_id": match["away_team_id"]}, {"_id": 0})
    
    is_home = any(m["user_id"] == user.user_id for m in home_team.get("members", []))
    is_away = any(m["user_id"] == user.user_id for m in away_team.get("members", []))
    
    if not is_home and not is_away:
        raise HTTPException(status_code=403, detail="Not a team member")
    
    availability = {"user_id": user.user_id, "status": status}
    field = "home_availability" if is_home else "away_availability"
    
    # Remove existing
    await db.matches.update_one(
        {"match_id": match_id},
        {"$pull": {field: {"user_id": user.user_id}}}
    )
    
    # Add new
    await db.matches.update_one(
        {"match_id": match_id},
        {"$push": {field: availability}}
    )
    
    return {"message": "Availability updated"}

@api_router.post("/matches/{match_id}/assign")
async def assign_player_to_match(match_id: str, request: Request):
    user = await require_auth(request)
    body = await request.json()
    player_user_id = body.get("user_id")
    
    match = await db.matches.find_one({"match_id": match_id}, {"_id": 0})
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    
    # Check user is admin of one of the teams
    home_team = await db.teams.find_one({"team_id": match["home_team_id"]}, {"_id": 0})
    away_team = await db.teams.find_one({"team_id": match["away_team_id"]}, {"_id": 0})
    
    is_home_admin = any(m["user_id"] == user.user_id and m.get("is_admin") for m in home_team.get("members", []))
    is_away_admin = any(m["user_id"] == user.user_id and m.get("is_admin") for m in away_team.get("members", []))
    
    if not is_home_admin and not is_away_admin:
        raise HTTPException(status_code=403, detail="Admin access required")
    
    # Get player info
    player = await db.users.find_one({"user_id": player_user_id}, {"_id": 0})
    if not player:
        raise HTTPException(status_code=404, detail="Player not found")
    
    # Determine which team the player belongs to
    is_home_player = any(m["user_id"] == player_user_id for m in home_team.get("members", []))
    is_away_player = any(m["user_id"] == player_user_id for m in away_team.get("members", []))
    
    # SECURITY: Admin can only assign players from their own team
    if is_home_admin and not is_home_player:
        raise HTTPException(status_code=403, detail="You can only assign players from your own team")
    if is_away_admin and not is_away_player:
        raise HTTPException(status_code=403, detail="You can only assign players from your own team")
    
    field = "home_assignments" if is_home_player else "away_assignments"
    
    # Check player is available
    availability_field = "home_availability" if is_home_player else "away_availability"
    player_availability = next(
        (a for a in match.get(availability_field, []) if a["user_id"] == player_user_id),
        None
    )
    
    if not player_availability or player_availability["status"] != "available":
        raise HTTPException(status_code=400, detail="Player must be available")
    
    assignment = {"user_id": player_user_id, "name": player["name"], "confirmed": False}
    
    # Remove existing assignment
    await db.matches.update_one(
        {"match_id": match_id},
        {"$pull": {field: {"user_id": player_user_id}}}
    )
    
    # Add assignment
    await db.matches.update_one(
        {"match_id": match_id},
        {"$push": {field: assignment}}
    )
    
    # Notify player
    await notify_user(
        player_user_id,
        "match_assignment",
        "Match Assignment",
        f"You've been assigned to a match on {match.get('date', 'TBD')}",
        {"match_id": match_id}
    )
    
    return {"message": "Player assigned"}

@api_router.post("/matches/{match_id}/confirm-assignment")
async def confirm_match_assignment(match_id: str, request: Request):
    user = await require_auth(request)
    
    match = await db.matches.find_one({"match_id": match_id}, {"_id": 0})
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    
    # Update confirmation status
    for field in ["home_assignments", "away_assignments"]:
        await db.matches.update_one(
            {"match_id": match_id, f"{field}.user_id": user.user_id},
            {"$set": {f"{field}.$.confirmed": True}}
        )
    
    return {"message": "Assignment confirmed"}

@api_router.post("/matches/{match_id}/decline-assignment")
async def decline_match_assignment(match_id: str, request: Request):
    """Decline a match assignment - removes user from assignments"""
    user = await require_auth(request)
    
    match = await db.matches.find_one({"match_id": match_id}, {"_id": 0})
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    
    # Remove user from assignments
    await db.matches.update_one(
        {"match_id": match_id},
        {"$pull": {"home_assignments": {"user_id": user.user_id}}}
    )
    await db.matches.update_one(
        {"match_id": match_id},
        {"$pull": {"away_assignments": {"user_id": user.user_id}}}
    )
    
    # Also update availability to unavailable
    for field in ["home_availability", "away_availability"]:
        await db.matches.update_one(
            {"match_id": match_id, f"{field}.user_id": user.user_id},
            {"$set": {f"{field}.$.status": "unavailable"}}
        )
    
    return {"message": "Assignment declined"}

@api_router.post("/matches/{match_id}/score")
async def submit_match_score(match_id: str, request: Request):
    user = await require_auth(request)
    body = await request.json()
    
    match = await db.matches.find_one({"match_id": match_id}, {"_id": 0})
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    
    # Check user is admin of one of the teams
    home_team = await db.teams.find_one({"team_id": match["home_team_id"]}, {"_id": 0})
    away_team = await db.teams.find_one({"team_id": match["away_team_id"]}, {"_id": 0})
    
    is_home_admin = any(m["user_id"] == user.user_id and m.get("is_admin") for m in home_team.get("members", []))
    is_away_admin = any(m["user_id"] == user.user_id and m.get("is_admin") for m in away_team.get("members", []))
    
    if not is_home_admin and not is_away_admin:
        raise HTTPException(status_code=403, detail="Admin access required")
    
    games = body.get("games", [])
    home_final_score = body.get("home_final_score", 0)
    away_final_score = body.get("away_final_score", 0)
    winner_team_id = body.get("winner_team_id")
    
    await db.matches.update_one(
        {"match_id": match_id},
        {
            "$set": {
                "games": games,
                "home_final_score": home_final_score,
                "away_final_score": away_final_score,
                "winner_team_id": winner_team_id,
                "score_submitted_by": user.user_id,
                "status": "completed"
            }
        }
    )
    
    # Notify opposing team's admins
    opposing_team = away_team if is_home_admin else home_team
    for member in opposing_team.get("members", []):
        if member.get("is_admin"):
            await notify_user(
                member["user_id"],
                "score_confirmation",
                "Match Score Submitted",
                f"Please confirm the score for {home_team['name']} vs {away_team['name']}",
                {"match_id": match_id}
            )
    
    return {"message": "Score submitted"}

@api_router.post("/matches/{match_id}/confirm-score")
async def confirm_match_score(match_id: str, request: Request):
    user = await require_auth(request)
    
    match = await db.matches.find_one({"match_id": match_id}, {"_id": 0})
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    
    # Check user is admin of the opposing team
    submitter_team_id = None
    if match.get("score_submitted_by"):
        home_team = await db.teams.find_one({"team_id": match["home_team_id"]}, {"_id": 0})
        away_team = await db.teams.find_one({"team_id": match["away_team_id"]}, {"_id": 0})
        
        is_home = any(m["user_id"] == match["score_submitted_by"] for m in home_team.get("members", []))
        opposing_team = away_team if is_home else home_team
        
        is_opposing_admin = any(m["user_id"] == user.user_id and m.get("is_admin") for m in opposing_team.get("members", []))
        if not is_opposing_admin:
            raise HTTPException(status_code=403, detail="Opposing team admin must confirm")
    
    await db.matches.update_one(
        {"match_id": match_id},
        {"$set": {"score_confirmed": True, "status": "confirmed"}}
    )
    
    # Update league standings
    if match.get("winner_team_id"):
        league = await db.leagues.find_one({"league_id": match["league_id"]}, {"_id": 0})
        
        winner_id = match["winner_team_id"]
        loser_id = match["away_team_id"] if winner_id == match["home_team_id"] else match["home_team_id"]
        
        # Update winner
        await db.leagues.update_one(
            {"league_id": match["league_id"], "teams.team_id": winner_id},
            {
                "$inc": {
                    "teams.$.wins": 1,
                    "teams.$.points_for": match["home_final_score"] if winner_id == match["home_team_id"] else match["away_final_score"],
                    "teams.$.points_against": match["away_final_score"] if winner_id == match["home_team_id"] else match["home_final_score"]
                }
            }
        )
        
        # Update loser
        await db.leagues.update_one(
            {"league_id": match["league_id"], "teams.team_id": loser_id},
            {
                "$inc": {
                    "teams.$.losses": 1,
                    "teams.$.points_for": match["home_final_score"] if loser_id == match["home_team_id"] else match["away_final_score"],
                    "teams.$.points_against": match["away_final_score"] if loser_id == match["home_team_id"] else match["home_final_score"]
                }
            }
        )
    
    # Notify ALL league members about the match result
    league = await db.leagues.find_one({"league_id": match["league_id"]}, {"_id": 0})
    if league:
        home_team = await db.teams.find_one({"team_id": match["home_team_id"]}, {"_id": 0})
        away_team = await db.teams.find_one({"team_id": match["away_team_id"]}, {"_id": 0})
        
        home_name = home_team.get("name", "Home Team") if home_team else "Home Team"
        away_name = away_team.get("name", "Away Team") if away_team else "Away Team"
        
        home_score = match.get("home_final_score", 0)
        away_score = match.get("away_final_score", 0)
        
        result_msg = f"{home_name} {home_score} - {away_score} {away_name}"
        
        # Notify all members of all teams in the league
        for league_team in league.get("teams", []):
            team = await db.teams.find_one({"team_id": league_team["team_id"]}, {"_id": 0})
            if team:
                for member in team.get("members", []):
                    await notify_user(
                        member["user_id"],
                        "match_result",
                        "League Match Result",
                        result_msg,
                        {"match_id": match_id, "league_id": match["league_id"]}
                    )
    
    return {"message": "Score confirmed"}

# ==================== NOTIFICATION ROUTES ====================

@api_router.get("/notifications")
async def get_notifications(request: Request):
    user = await require_auth(request)
    
    notifications = await db.notifications.find(
        {"user_id": user.user_id},
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    return notifications

@api_router.get("/notifications/unread-count")
async def get_unread_count(request: Request):
    user = await require_auth(request)
    
    count = await db.notifications.count_documents({
        "user_id": user.user_id,
        "read": False
    })
    
    return {"count": count}

@api_router.post("/notifications/{notification_id}/read")
async def mark_notification_read(notification_id: str, request: Request):
    user = await require_auth(request)
    
    await db.notifications.update_one(
        {"notification_id": notification_id, "user_id": user.user_id},
        {"$set": {"read": True}}
    )
    
    return {"message": "Marked as read"}

@api_router.post("/notifications/read-all")
async def mark_all_read(request: Request):
    user = await require_auth(request)
    
    await db.notifications.update_many(
        {"user_id": user.user_id, "read": False},
        {"$set": {"read": True}}
    )
    
    return {"message": "All marked as read"}

@api_router.delete("/notifications/clear-read")
async def clear_read_notifications(request: Request):
    """Delete all read notifications for the current user"""
    user = await require_auth(request)
    
    result = await db.notifications.delete_many({
        "user_id": user.user_id,
        "read": True
    })
    
    return {"message": f"Cleared {result.deleted_count} notifications"}

@api_router.delete("/notifications/clear-all")
async def clear_all_notifications(request: Request):
    """Delete all notifications for the current user"""
    user = await require_auth(request)
    
    result = await db.notifications.delete_many({
        "user_id": user.user_id
    })
    
    return {"message": f"Cleared {result.deleted_count} notifications"}

@api_router.delete("/notifications/{notification_id}")
async def delete_notification(notification_id: str, request: Request):
    """Delete a single notification"""
    user = await require_auth(request)
    
    await db.notifications.delete_one({
        "notification_id": notification_id,
        "user_id": user.user_id
    })
    
    return {"message": "Notification deleted"}

# ==================== VENUES ====================

@api_router.get("/leagues/{league_id}/venues")
async def get_league_venues(league_id: str, request: Request):
    """Get saved venues for a league"""
    user = await require_auth(request)
    
    # Verify user has access to this league (is in a team in the league)
    user_teams = await db.teams.find({"members.user_id": user.user_id, "league_id": league_id}).to_list(10)
    if not user_teams:
        raise HTTPException(status_code=403, detail="Access denied")
    
    venues = await db.venues.find({"league_id": league_id}, {"_id": 0}).to_list(100)
    return venues

@api_router.post("/leagues/{league_id}/venues")
async def save_league_venue(league_id: str, request: Request):
    """Save a venue to a league for quick selection"""
    user = await require_auth(request)
    body = await request.json()
    
    venue_name = body.get("name", "").strip()
    venue_address = body.get("address", "").strip()
    
    if not venue_name:
        raise HTTPException(status_code=400, detail="Venue name is required")
    
    # Verify user has access to this league
    user_teams = await db.teams.find({"members.user_id": user.user_id, "league_id": league_id}).to_list(10)
    if not user_teams:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Check if venue already exists (by name)
    existing = await db.venues.find_one({
        "league_id": league_id,
        "name": {"$regex": f"^{venue_name}$", "$options": "i"}
    })
    
    if existing:
        # Update existing venue
        await db.venues.update_one(
            {"venue_id": existing["venue_id"]},
            {"$set": {"address": venue_address, "updated_at": datetime.now(timezone.utc).isoformat()}}
        )
        return {"message": "Venue updated", "venue_id": existing["venue_id"]}
    
    # Create new venue
    venue_id = generate_id("venue")
    venue = {
        "venue_id": venue_id,
        "league_id": league_id,
        "name": venue_name,
        "address": venue_address,
        "created_by": user.user_id,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.venues.insert_one(venue)
    return {"message": "Venue saved", "venue_id": venue_id}

@api_router.delete("/leagues/{league_id}/venues/{venue_id}")
async def delete_league_venue(league_id: str, venue_id: str, request: Request):
    """Delete a venue from a league"""
    user = await require_auth(request)
    
    # Verify user is a league manager
    league = await db.leagues.find_one({"league_id": league_id}, {"_id": 0})
    if not league or user.user_id not in league.get("manager_user_ids", []):
        raise HTTPException(status_code=403, detail="Manager access required")
    
    await db.venues.delete_one({"venue_id": venue_id, "league_id": league_id})
    return {"message": "Venue deleted"}

# ==================== HEALTH CHECK ====================

@api_router.get("/")
async def root():
    return {"message": "Grudge API is running", "version": "1.0.0"}

@api_router.get("/health")
async def health_check():
    return {"status": "healthy"}

# Include the router
app.include_router(api_router)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
